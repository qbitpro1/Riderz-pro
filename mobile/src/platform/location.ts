import { requireOptionalNativeModule } from "expo";
import type * as Location from "expo-location";
import { Platform } from "react-native";

export type Position = { state: "here"; lat: number; lng: number } | { state: "denied" } | { state: "off" } | { state: "unavailable" };

/** Where the phone is now. Asks for permission at the tap, never before; an older build says "unavailable". */
export async function whereAmI(): Promise<Position> {
  // Asked first: loading the library where the phone's part is missing would stop the app.
  if (Platform.OS !== "web" && !requireOptionalNativeModule("ExpoLocation")) return { state: "unavailable" };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const lib = require("expo-location") as typeof Location;
  try {
    const { granted } = await lib.requestForegroundPermissionsAsync();
    if (!granted) return { state: "denied" };
    if (!(await lib.hasServicesEnabledAsync())) return { state: "off" };
    const p = await lib.getCurrentPositionAsync({ accuracy: lib.Accuracy.High });
    return { state: "here", lat: p.coords.latitude, lng: p.coords.longitude };
  } catch {
    return { state: "off" };
  }
}
