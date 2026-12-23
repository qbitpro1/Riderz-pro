import "server-only";
import { createPublicKey, verify, type JsonWebKey, type KeyObject } from "node:crypto";
import { googleClientId, googleUrl, GoogleSignInError, profileFromIdToken, type GoogleProfile } from "./google-auth";
import { ApiError, rateLimit } from "./http";
import { seal, sha256, unseal } from "./security";

/**
 * "Continue with Google" in the buyer app. The phone gets an ID token from Google and passes it on, so
 * unlike the website's it can't be trusted for where it came from. Checked here: Google's signature, then
 * the same claims as on the website, then the nonce: a code we made, that Google wrote into the token,
 * and that works once. A token copied from a log or meant for our website is refused.
 */

const NONCE_MINUTES = 10;
const NONCE_MARK = "google-nonce:";
const USED = "That Google sign-in has already been used or took too long. Please try again.";

/** A one-use code for one Google sign-in. Sealed with our own key, so nothing needs storing until it is used. */
export const newGoogleNonce = (now = Date.now()): string => Buffer.from(seal(NONCE_MARK + now)).toString("base64url");

/** Made by us in the last few minutes? */
export function freshNonce(nonce: string, now = Date.now()): boolean {
  try {
    const text = unseal(Buffer.from(nonce, "base64url").toString("utf8"));
    if (!text.startsWith(NONCE_MARK)) return false;
    const age = now - Number(text.slice(NONCE_MARK.length));
    return age >= -60_000 && age <= NONCE_MINUTES * 60_000;
  } catch {
    return false;
  }
}

/* ----------------------------------------------------------- Google's keys */

type Keys = { byId: Map<string, KeyObject>; fetchedAt: number; until: number };
let keys: Keys | null = null;

async function fetchKeys(now: number): Promise<Keys> {
  const res = await fetch(googleUrl("keys"), { cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const body = res?.ok ? ((await res.json().catch(() => null)) as { keys?: (JsonWebKey & { kid?: string })[] } | null) : null;
  // Not the shopper's fault, and nothing to do with their Google account.
  if (!res || !Array.isArray(body?.keys)) throw new ApiError(424, "google_unreachable", "We couldn't reach Google just now. Try again, or sign in another way.");
  const byId = new Map<string, KeyObject>();
  for (const k of body.keys) if (k.kid && k.kty === "RSA") byId.set(k.kid, createPublicKey({ key: k, format: "jwk" }));
  // Google says how long its keys may be kept.
  const seconds = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") ?? "")?.[1] ?? 3600);
  return { byId, fetchedAt: now, until: now + Math.min(Math.max(seconds, 300), 86_400) * 1000 };
}

async function googleKey(kid: string, now: number): Promise<KeyObject | null> {
  if (!keys || now > keys.until) keys = await fetchKeys(now);
  // A key we don't know may be a new one. Asked at most once a minute, so made-up tokens can't flood Google.
  else if (!keys.byId.has(kid) && now - keys.fetchedAt > 60_000) keys = await fetchKeys(now);
  return keys.byId.get(kid) ?? null;
}

/* --------------------------------------------------------------- the token */

const BAD = () => new GoogleSignInError("That sign-in did not come from Google.");

function part(text: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(Buffer.from(text, "base64url").toString("utf8"));
    if (v && typeof v === "object") return v as Record<string, unknown>;
  } catch {}
  throw BAD();
}

/** The person a phone's ID token stands for. Throws GoogleSignInError unless every check passes. */
export async function verifyGoogleToken(idToken: string, nonce: string, now = Date.now()): Promise<GoogleProfile> {
  const clientId = googleClientId();
  if (!clientId) throw new GoogleSignInError("Google sign-in isn't available yet. Please sign in another way.");
  const pieces = idToken.split(".");
  if (pieces.length !== 3) throw BAD();
  const [head, body, signature] = pieces as [string, string, string];
  const { alg, kid } = part(head);
  // Never the token's own idea of how to check it: Google signs with RS256.
  if (alg !== "RS256" || typeof kid !== "string") throw BAD();
  const key = await googleKey(kid, now);
  if (!key || !verify("RSA-SHA256", Buffer.from(`${head}.${body}`), key, Buffer.from(signature, "base64url"))) throw BAD();

  const profile = profileFromIdToken(idToken, clientId, now);
  if (part(body).nonce !== nonce || !freshNonce(nonce, now)) throw new GoogleSignInError(USED);
  return profile;
}

/** The first use of a nonce passes and every later one fails, on whichever server it arrives. */
export async function spendNonce(nonce: string): Promise<void> {
  try {
    await rateLimit(`google-nonce:${sha256(nonce)}`, 1, 60 * 60);
  } catch (err) {
    if (err instanceof ApiError && err.code === "rate_limited") throw new GoogleSignInError(USED);
    throw err;
  }
}
