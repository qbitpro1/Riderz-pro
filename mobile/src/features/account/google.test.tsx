import type { AppConfig, Customer } from "@contract";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { api, ApiFailure } from "@/api/client";
import { useConfig } from "@/api/queries";
import SignIn from "@/app/sign-in";
import { askGoogle, hasGoogle } from "@/platform/google";
import { useSession } from "@/stores/session";
import { googleOffered } from "./google";

const mockBack = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ back: mockBack, canGoBack: () => true, replace: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("@/lib/haptics", () => ({ haptic: { success: jest.fn(), error: jest.fn() } }));
jest.mock("@/platform/vault", () => ({ readSecret: () => null, keepSecret: () => {} }));
jest.mock("@/platform/google", () => ({ hasGoogle: jest.fn(), askGoogle: jest.fn() }));
jest.mock("@/api/queries", () => ({ useConfig: jest.fn() }));
jest.mock("@/api/client", () => ({ ...jest.requireActual("@/api/client"), api: jest.fn() }));

const signIn = (google?: string | null): AppConfig["signIn"] => ({ codes: { mobile: true, email: true }, passwordSignUp: { mobile: false, email: false }, google });
const customer = { id: "c1", name: "Asha" } as Customer;
const press = () => fireEvent.press(screen.getByLabelText("Continue with Google"));

beforeEach(() => {
  mockBack.mockReset();
  useSession.getState().end();
  (hasGoogle as jest.Mock).mockReturnValue(true);
  (useConfig as jest.Mock).mockReturnValue({ data: { signIn: signIn("web-client") } });
  (askGoogle as jest.Mock).mockReset().mockResolvedValue({ state: "token", idToken: "a.b.c" });
  (api as jest.Mock).mockReset().mockImplementation(async (path: string) => (path === "/auth/google/start" ? { nonce: "n1" } : { token: "t1", customer, created: false }));
});

test("offered only when the server has it and this build can do it", () => {
  expect(googleOffered(signIn("web-client"))).toBe("web-client");
  for (const s of [undefined, signIn(), signIn(null), signIn("")]) expect(googleOffered(s)).toBeNull(); // an older server says nothing
  (hasGoogle as jest.Mock).mockReturnValue(false);
  expect(googleOffered(signIn("web-client"))).toBeNull();
});

test("no button when it isn't offered", async () => {
  (useConfig as jest.Mock).mockReturnValue({ data: { signIn: signIn(null) } });
  await render(<SignIn />);
  expect(screen.queryByLabelText("Continue with Google")).toBeNull();
});

test("signs in with our nonce, and the phone's cart is still to be joined", async () => {
  await render(<SignIn />);
  await press();
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
  expect(askGoogle).toHaveBeenCalledWith("web-client", "n1");
  expect(api).toHaveBeenLastCalledWith("/auth/google", { method: "POST", body: { idToken: "a.b.c", nonce: "n1" } });
  expect(useSession.getState().session).toEqual({ token: "t1", customer, joined: false });
});

test("a first sign-in without a name asks for one", async () => {
  (api as jest.Mock).mockImplementation(async (path: string) => (path === "/auth/google/start" ? { nonce: "n1" } : { token: "t1", customer: { ...customer, name: null }, created: true }));
  await render(<SignIn />);
  await press();
  expect(await screen.findByText("What's your name?")).toBeTruthy();
});

test("closing Google's screen says nothing", async () => {
  (askGoogle as jest.Mock).mockResolvedValue({ state: "cancelled" });
  await render(<SignIn />);
  await press();
  await waitFor(() => expect(askGoogle).toHaveBeenCalled());
  expect(screen.queryByRole("alert")).toBeNull();
  expect(api).toHaveBeenCalledTimes(1);
  expect(useSession.getState().session).toBeNull();
});

test.each([
  ["failed", /didn't work/],
  ["no-account", /no Google account/],
])("%s is said in plain words", async (state, words) => {
  (askGoogle as jest.Mock).mockResolvedValue({ state });
  await render(<SignIn />);
  await press();
  expect(await screen.findByText(words)).toBeTruthy();
  expect(useSession.getState().session).toBeNull();
});

test("without internet Google's screen never opens", async () => {
  (api as jest.Mock).mockRejectedValue(new ApiFailure("offline", "Check your internet connection and try again."));
  await render(<SignIn />);
  await press();
  expect(await screen.findByText(/internet connection/)).toBeTruthy();
  expect(askGoogle).not.toHaveBeenCalled();
});
