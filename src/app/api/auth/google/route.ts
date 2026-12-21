import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { safeNext } from "@/lib/account/types";
import { clientIp, rateLimit } from "@/lib/server/http";
import { GOOGLE_COOKIE, googleEnabled, startGoogle } from "@/lib/server/google-auth";

export const dynamic = "force-dynamic";

/** GET ?next=/path → redirects to Google's account picker (customers only). */
export async function GET(req: Request) {
  const back = new URL("/account/sign-in", req.url);
  if (!googleEnabled()) {
    back.searchParams.set("error", "google_off");
    return NextResponse.redirect(back, 303);
  }
  try {
    await rateLimit(`google-start:${clientIp(req)}`, 30, 10 * 60);
  } catch {
    back.searchParams.set("error", "google_busy");
    return NextResponse.redirect(back, 303);
  }
  const next = safeNext(new URL(req.url).searchParams.get("next"));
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
