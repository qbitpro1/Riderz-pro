import { useColorScheme } from "react-native";
import { dark, light, type Colors } from "./tokens";

export * from "./tokens";

/** The colours for the phone's light or dark setting. Dark when the phone doesn't say. */
export function useColors(): Colors {
  return useColorScheme() === "light" ? light : dark;
}
