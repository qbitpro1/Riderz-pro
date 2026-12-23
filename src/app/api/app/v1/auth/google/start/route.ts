import { appOk, appRoute } from "@/lib/server/app/http";
import { googleEnabled } from "@/lib/server/google-auth";
import { newGoogleNonce } from "@/lib/server/google-token";
import { ApiError, clientIp, rateLimit } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** POST → { nonce }: a one-use code the app gives Google, who writes it into the token. */
export const POST = appRoute(async (req) => {
  await rateLimit(`google-start:${clientIp(req)}`, 30, 10 * 60);
  if (!googleEnabled()) throw new ApiError(409, "google_off", "Google sign-in isn't available yet. Please sign in another way.");
  return appOk({ nonce: newGoogleNonce() });
});
