import { Platform, TurboModuleRegistry } from "react-native";
import { askGoogle, hasGoogle } from "./google";

const mockGoogle = { configure: jest.fn(), presentExplicitSignIn: jest.fn(), signOut: jest.fn(async () => {}) };
const mockLoaded = jest.fn();
let mockHas = true;
jest.mock("react-native-nitro-modules", () => {
  mockLoaded("nitro");
  return { NitroModules: { hasHybridObject: (name: string) => mockHas && name === "NitroGoogleSignin" } };
});
jest.mock("react-native-nitro-google-signin", () => {
  mockLoaded("google");
  return { GoogleOneTapSignIn: mockGoogle };
});

const phone = (os: "android" | "ios", native: boolean) => {
  jest.replaceProperty(Platform, "OS", os);
  jest.spyOn(TurboModuleRegistry, "get").mockImplementation(((name: string) => (native && name === "NitroModules" ? {} : null)) as typeof TurboModuleRegistry.get);
};
beforeEach(() => {
  mockHas = true;
  mockGoogle.configure.mockReset();
  mockGoogle.presentExplicitSignIn.mockReset();
  jest.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

// First, while neither library has been loaded by another test.
test("a build without the native part never touches the libraries: loading them would stop the app", async () => {
  phone("android", false);
  expect(hasGoogle()).toBe(false);
  await expect(askGoogle("web-client", "n")).resolves.toEqual({ state: "failed" });
  phone("ios", true);
  expect(hasGoogle()).toBe(false);
  expect(mockLoaded).not.toHaveBeenCalled();
});

test("a build with only half of it has no Google sign-in", () => {
  phone("android", true);
  mockHas = false;
  expect(hasGoogle()).toBe(false);
});

test("asks with the website's client and our nonce, and leaves nothing of Google's on the phone", async () => {
  phone("android", true);
  mockGoogle.presentExplicitSignIn.mockResolvedValue({ type: "success", data: { idToken: "a.b.c" } });
  await expect(askGoogle("web-client", "n")).resolves.toEqual({ state: "token", idToken: "a.b.c" });
  expect(mockGoogle.configure).toHaveBeenCalledWith({ webClientId: "web-client", nonce: "n" });
  expect(mockGoogle.signOut).toHaveBeenCalled();
});

test("closing the screen, no account and a fault are told apart", async () => {
  phone("android", true);
  mockGoogle.presentExplicitSignIn.mockResolvedValueOnce({ type: "cancelled", data: null });
  await expect(askGoogle("c", "n")).resolves.toEqual({ state: "cancelled" });
  mockGoogle.presentExplicitSignIn.mockResolvedValueOnce({ type: "noSavedCredentialFound", data: null });
  await expect(askGoogle("c", "n")).resolves.toEqual({ state: "no-account" });
  mockGoogle.presentExplicitSignIn.mockRejectedValueOnce(new Error("[DEVELOPER_ERROR] wrong SHA-1"));
  await expect(askGoogle("c", "n")).resolves.toEqual({ state: "failed" });
});
