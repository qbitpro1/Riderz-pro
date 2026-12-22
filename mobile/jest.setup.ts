// Reanimated's own stand-in, so animations finish at once in tests.
require("react-native-reanimated").setUpTests();
// Gesture Handler connects itself to the phone's drawing thread on import; tests don't have one.
jest.mock("react-native-gesture-handler/lib/module/handlers/gestures/installUIRuntimeBindings", () => ({ installUIRuntimeBindings: () => undefined }));
