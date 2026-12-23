import "server-only";
import { createHash, randomBytes } from "node:crypto";

/**
 * "Continue with Google" for customers (OpenID Connect, authorization code flow with PKCE and a
 * state check). Turned on by GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (a Web OAuth client in
 * Google Cloud whose redirect URI is <NEXT_PUBLIC_SITE_URL>/api/auth/google/callback).
 *
 * The ID token is read straight from Google's token endpoint over TLS with our client secret, so,
 * as OpenID Connect allows for that case, its signature is not checked again; its issuer, audience,
 * expiry and email_verified are. The buyer app's tokens come from a phone instead, so theirs is:
 * see google-token.ts.
 */

export const GOOGLE_COOKIE = "rzp_google_oauth";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);

export const googleEnabled = () => Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());

/** The app asks Google for a token meant for this client. An ID that every sign-in page shows, not a secret. */
export const googleClientId = (): string | null => (googleEnabled() ? process.env.GOOGLE_CLIENT_ID!.trim() : null);

/** Where Google answers. Tests point GOOGLE_API_BASE at a stand-in; production ignores it. */
export function googleUrl(what: "token" | "keys"): string {
  const override = process.env.GOOGLE_API_BASE?.trim();
  if (override && process.env.NODE_ENV !== "production") return `${override.replace(/\/+$/, "")}/${what}`;
  return what === "token" ? "https://oauth2.googleapis.com/token" : "https://www.googleapis.com/oauth2/v3/certs";
}

const b64url = (buf: Buffer) => buf.toString("base64url");

/** The site's own origin for the redirect URI: the configured site address, else the request's. */
export function callbackUrl(req: Request): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/+$/, "");
  return `${base}/api/auth/google/callback`;
}

/**
 * A redirect to a page of this site. The address is relative: behind nginx the request's own URL is
 * http://localhost:3000, so an absolute one built from it would send the visitor to their own computer.
 */
export function redirectOnSite(path: string): Response {
  return new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
}

/** A fresh state and PKCE pair, and the Google URL to send the browser to. */
export function startGoogle(req: Request): { url: string; state: string; verifier: string } {
  const state = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    redirect_uri: callbackUrl(req),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return { url: url.toString(), state, verifier };
}

export type GoogleProfile = { email: string; name: string | null; sub: string };

export class GoogleSignInError extends Error {}

/**
 * Reads an ID token's payload and checks the claims we rely on, but NOT its signature: only for a token
 * that came straight from Google, or whose signature was checked first (google-token.ts).
 */
export function profileFromIdToken(idToken: string, clientId: string, now = Date.now()): GoogleProfile {
  const part = idToken.split(".")[1];
  if (!part) throw new GoogleSignInError("Google sent an unreadable answer.");
  let claims: Record<string, unknown> | null = null;
  try {
    claims = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {}
  if (!claims || typeof claims !== "object") throw new GoogleSignInError("Google sent an unreadable answer.");
  if (!ISSUERS.has(String(claims.iss))) throw new GoogleSignInError("That sign-in did not come from Google.");
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(clientId)) throw new GoogleSignInError("That sign-in was meant for another site.");
  if (typeof claims.exp !== "number" || claims.exp * 1000 < now - 60_000) throw new GoogleSignInError("That Google sign-in has expired. Please try again.");
  const email = typeof claims.email === "string" ? claims.email.trim().toLowerCase() : "";
  if (!email || (claims.email_verified !== true && claims.email_verified !== "true")) {
    throw new GoogleSignInError("Your Google account's email is not verified. Sign in with a code instead.");
  }
  const name = typeof claims.name === "string" && claims.name.trim() ? claims.name.trim().slice(0, 80) : null;
  return { email, name, sub: String(claims.sub ?? "") };
}

/** Swaps the code Google sent back for the signed-in person's verified email and name. */
export async function finishGoogle(req: Request, code: string, verifier: string): Promise<GoogleProfile> {
  const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
  const res = await fetch(googleUrl("token"), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      redirect_uri: callbackUrl(req),
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res?.ok) throw new GoogleSignInError("Google did not confirm the sign-in. Please try again.");
  const body = (await res.json().catch(() => ({}))) as { id_token?: string };
  if (!body.id_token) throw new GoogleSignInError("Google did not confirm the sign-in. Please try again.");
  return profileFromIdToken(body.id_token, clientId);
}
