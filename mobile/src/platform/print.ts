import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

export const canPrint = (): boolean => Platform.OS === "web" || requireOptionalNativeModule("ExpoPrint") !== null;

/** Opens the phone's own print screen, where it can also be saved as a PDF. */
export async function printPage(html: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const print = require("expo-print") as typeof import("expo-print");
  // Closing the print screen counts as an error on iPhones; it isn't one.
  await print.printAsync({ html }).catch(() => {});
}
