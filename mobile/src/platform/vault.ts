import { requireOptionalNativeModule } from "expo";

/**
 * The phone's protected storage (Keystore on Android, Keychain on iOS). Only the sign-in lives here.
 * An app built before this was added doesn't have it: then a sign-in lasts until the app is closed,
 * and is never written anywhere less safe.
 */
type Vault = { getItem(key: string): string | null; setItem(key: string, value: string): void; deleteItemAsync(key: string): Promise<void> };

function load(): Vault | null {
  // Asked first: loading the library where the phone's part is missing would stop the app.
  if (!requireOptionalNativeModule("ExpoSecureStore")) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("expo-secure-store") as Vault;
}
const vault = load();

export function readSecret(name: string): string | null {
  try {
    return vault?.getItem(name) ?? null;
  } catch {
    return null; // written by another copy of the app, or the phone's keys were reset: sign in again
  }
}

export function keepSecret(name: string, value: string | null): void {
  try {
    if (value === null) vault?.deleteItemAsync(name).catch(() => {});
    else vault?.setItem(name, value);
  } catch {
    // Still signed in until the app closes.
  }
}
