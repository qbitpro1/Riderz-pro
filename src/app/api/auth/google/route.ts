import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { safeNext, signInAgain } from "@/lib/account/types";
import { clientIp, rateLimit } from "@/lib/server/http";
import { GOOGLE_COOKIE, googleEnabled, redirectOnSite, startGoogle } from "@/lib/server/google-auth";

export const dynamic = "force-dynamic";

/** GET ?next=/path → redirects to Google's account picker (customers only). */
export async function GET(req: Request) {
  const next = safeNext(new URL(req.url).searchParams.get("next"));
  if (!googleEnabled()) return redirectOnSite(signInAgain("google_off", next));
  try {
    await rateLimit(`google-start:${clientIp(req)}`, 30, 10 * 60);
  } catch {
    return redirectOnSite(signInAgain("google_busy", next));
  }
  const { url, state, verifier } = startGoogle(req);
  (await cookies()).set(GOOGLE_COOKIE, JSON.stringify({ state, verifier, next }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/google",
    maxAge: 10 * 60,
  });
  return NextResponse.redirect(url, 303);
}
