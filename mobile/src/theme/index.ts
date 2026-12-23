import { useColorScheme, useWindowDimensions } from "react-native";
import { dark, light, type Colors } from "./tokens";

export * from "./tokens";

/** The colours for the phone's light or dark setting. Dark when the phone doesn't say. */
export function useColors(): Colors {
  return useColorScheme() === "light" ? light : dark;
}

/** The phone's text size is set so large that things side by side need more room, or a line each. */
export function useBigText(): boolean {
  return useWindowDimensions().fontScale > 1.3;
}
