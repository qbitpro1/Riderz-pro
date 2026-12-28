import { cookies } from "next/headers";
import { safeNext, signInAgain } from "@/lib/account/types";
import { signInWithGoogle } from "@/lib/server/customers";
import { GOOGLE_COOKIE, GoogleSignInError, finishGoogle, googleEnabled, redirectOnSite } from "@/lib/server/google-auth";
import { fail as logFailure } from "@/lib/server/http";
import { sameHash } from "@/lib/server/security";

export const dynamic = "force-dynamic";

/** GET ?code&state, from Google → signs the customer in and sends them where they were going. */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const jar = await cookies();
  const saved = jar.get(GOOGLE_COOKIE)?.value;
  jar.delete({ name: GOOGLE_COOKIE, path: "/api/auth/google" });

  let pending: { state?: string; verifier?: string; next?: string } = {};
  try {
    pending = JSON.parse(saved ?? "{}") ?? {};
  } catch {}
  const fail = (reason: string) => redirectOnSite(signInAgain(reason, pending.next));
  if (!googleEnabled()) return fail("google_off");
  // "access_denied": the person pressed Cancel on Google's page. Anything else is a fault.
  const refused = params.get("error");
  if (refused) return fail(refused === "access_denied" ? "google_cancelled" : "google_failed");

  const state = params.get("state") ?? "";
  const code = params.get("code") ?? "";
  if (!pending.state || !pending.verifier || !code || state.length !== pending.state.length || !sameHash(state, pending.state)) {
    return fail("google_expired");
  }
  try {
    const profile = await finishGoogle(req, code, pending.verifier);
    await signInWithGoogle(profile.email, profile.name, req.headers.get("user-agent"));
  } catch (err) {
    // The visitor is on a page, not in a script: anything else goes in the log and back to the sign-in page too.
    if (!(err instanceof GoogleSignInError)) logFailure(err);
    return fail("google_failed");
  }
  return redirectOnSite(safeNext(pending.next));
}
