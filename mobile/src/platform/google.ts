import { Platform, TurboModuleRegistry } from "react-native";
import type * as Google from "react-native-nitro-google-signin";
import type * as Nitro from "react-native-nitro-modules";

export type GoogleAnswer = { state: "token"; idToken: string } | { state: "cancelled" } | { state: "no-account" } | { state: "failed" };

/**
 * Does this build have Google's sign-in screen? Android only for now: an iPhone app that offers Google must
 * also offer Sign in with Apple (App Review guideline 4.8), so the iPhone app leaves the native part out.
 */
export function hasGoogle(): boolean {
  // Asked first: loading the library where the phone's part is missing would stop the app.
  if (Platform.OS !== "android" || !TurboModuleRegistry.get("NitroModules")) return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { NitroModules } = require("react-native-nitro-modules") as typeof Nitro;
    return NitroModules.hasHybridObject("NitroGoogleSignin");
  } catch {
    return false;
  }
}

/** Android's own "choose an account" screen. `clientId` is the website's client: the token is meant for our server. */
export async function askGoogle(clientId: string, nonce: string): Promise<GoogleAnswer> {
  if (!hasGoogle()) return { state: "failed" };
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { GoogleOneTapSignIn: google } = require("react-native-nitro-google-signin") as typeof Google;
    google.configure({ webClientId: clientId, nonce });
    const r = await google.presentExplicitSignIn();
    if (r.type === "cancelled") return { state: "cancelled" };
    if (r.type === "noSavedCredentialFound") return { state: "no-account" };
    // The library keeps the token and profile on the phone. Our server's own token is all we need.
    google.signOut().catch(() => {});
    return r.data ? { state: "token", idToken: r.data.idToken } : { state: "failed" };
  } catch (err) {
    if (__DEV__) console.warn("Google sign-in:", err);
    return { state: "failed" };
  }
}
