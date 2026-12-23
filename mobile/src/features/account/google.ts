import type { AppConfig, SignedIn } from "@contract";
import { api, ApiFailure } from "@/api/client";
import { askGoogle, hasGoogle } from "@/platform/google";

/** The client ID to ask with, or null when the button would not work: off on the server, or not in this build. */
export const googleOffered = (signIn: AppConfig["signIn"] | undefined): string | null => (signIn?.google && hasGoogle() ? signIn.google : null);

/**
 * The whole sign-in: a one-use code from our server, Google's screen, and the token back to our server, which
 * checks it. Null when the shopper closed Google's screen. Every problem is an ApiFailure with plain words.
 */
export async function continueWithGoogle(clientId: string): Promise<SignedIn | null> {
  // First, so a phone without internet says so before Google's screen opens.
  const { nonce } = await api<{ nonce: string }>("/auth/google/start", { method: "POST" });
  const answer = await askGoogle(clientId, nonce);
  if (answer.state === "cancelled") return null;
  if (answer.state === "no-account") throw new ApiFailure("refused", "There is no Google account on this phone. Add one in the phone's settings, or sign in another way.");
  if (answer.state === "failed") throw new ApiFailure("refused", "Google sign-in didn't work. Please try again, or sign in another way.");
  return api<SignedIn>("/auth/google", { method: "POST", body: { idToken: answer.idToken, nonce } });
}
