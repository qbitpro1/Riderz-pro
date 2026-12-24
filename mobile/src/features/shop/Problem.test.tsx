import { fireEvent, render, screen } from "@testing-library/react-native";
import { ApiFailure } from "@/api/client";
import { Problem } from "./Problem";

const mockGo = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ navigate: mockGo }) }));

it("something that is gone leads on, instead of asking for it again", async () => {
  const retry = jest.fn();
  await render(<Problem error={new ApiFailure("refused", "This product is no longer available.", 404, "not_found")} onRetry={retry} />);
  expect(screen.getByText("This product is no longer available.")).toBeTruthy();
  expect(screen.queryByText("Try again")).toBeNull();
  await fireEvent.press(screen.getByText("Browse products"));
  expect(mockGo).toHaveBeenCalledWith("/categories");
  expect(retry).not.toHaveBeenCalled();
});

it("no connection offers another try", async () => {
  const retry = jest.fn();
  await render(<Problem error={new ApiFailure("offline", "Check your internet connection and try again.")} onRetry={retry} />);
  await fireEvent.press(screen.getByText("Try again"));
  expect(retry).toHaveBeenCalledTimes(1);
});
