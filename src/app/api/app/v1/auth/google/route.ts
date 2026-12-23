import { googleTokenSchema } from "@/lib/account/schemas";
import { appAgent, appOk, appRoute } from "@/lib/server/app/http";
import { signedIn } from "@/lib/server/app/sign-in";
import { signInWithGoogle } from "@/lib/server/customers";
import { GoogleSignInError } from "@/lib/server/google-auth";
import { spendNonce, verifyGoogleToken } from "@/lib/server/google-token";
import { ApiError, clientIp, rateLimit, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** POST { idToken, nonce } → { token, customer, created }. The nonce comes from /auth/google/start. */
export const POST = appRoute(async (req) => {
  await rateLimit(`cust-google-ip:${clientIp(req)}`, 20, 10 * 60);
  const { idToken, nonce } = await readJson(req, googleTokenSchema);
  try {
    const profile = await verifyGoogleToken(idToken, nonce);
    // Only once the token is proved good, so nobody can use up someone else's code.
    await spendNonce(nonce);
    const { token, created } = await signInWithGoogle(profile.email, profile.name, appAgent(req), "app");
    return appOk(await signedIn(token, created));
  } catch (err) {
    if (err instanceof GoogleSignInError) throw new ApiError(400, "google_refused", err.message);
    throw err;
  }
});
