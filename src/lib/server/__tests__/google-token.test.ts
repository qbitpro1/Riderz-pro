import { createHmac, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// A sign-in's nonce is spent in the database; here only the token itself is looked at.
vi.mock("@/lib/db/client", () => ({ sql: vi.fn(), DatabaseNotConfigured: class extends Error {} }));

const CLIENT = "123.apps.googleusercontent.com";
const google = generateKeyPairSync("rsa", { modulusLength: 2048 });
const stranger = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = (key: KeyObject, kid: string) => ({ ...key.export({ format: "jwk" }), kid, alg: "RS256", use: "sig" });
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");

let auth: typeof import("../google-token");
let Refused: typeof import("../google-auth").GoogleSignInError;
let nonce: string;
const asked = vi.fn();

function token(claims: Record<string, unknown> = {}, { key = google.privateKey, head = {} }: { key?: KeyObject; head?: Record<string, unknown> } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const text = `${b64({ alg: "RS256", kid: "k1", typ: "JWT", ...head })}.${b64({ iss: "https://accounts.google.com", aud: CLIENT, exp: now + 3600, iat: now, email: "Rider@Example.com", email_verified: true, name: "A Rider", sub: "42", nonce, ...claims })}`;
  return `${text}.${sign("RSA-SHA256", Buffer.from(text), key).toString("base64url")}`;
}

beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv("GOOGLE_CLIENT_ID", CLIENT);
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "not-a-real-secret");
  vi.stubEnv("GOOGLE_API_BASE", "");
  asked.mockReset().mockImplementation(async () => Response.json({ keys: [jwk(google.publicKey, "k1")] }, { headers: { "cache-control": "public, max-age=3600" } }));
  vi.stubGlobal("fetch", asked);
  auth = await import("../google-token");
  Refused = (await import("../google-auth")).GoogleSignInError;
  nonce = auth.newGoogleNonce();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("a token from a phone", () => {
  it("gives the verified email and name, and keeps Google's keys for the next one", async () => {
    await expect(auth.verifyGoogleToken(token(), nonce)).resolves.toEqual({ email: "rider@example.com", name: "A Rider", sub: "42" });
    await auth.verifyGoogleToken(token(), nonce);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(asked.mock.calls[0]![0]).toBe("https://www.googleapis.com/oauth2/v3/certs");
  });

  it.each<[string, Record<string, unknown>]>([
    ["another audience", { aud: "other.apps.googleusercontent.com" }],
    ["another issuer", { iss: "https://evil.example" }],
    ["an expired token", { exp: Math.floor(Date.now() / 1000) - 3600 }],
    ["an unverified email", { email_verified: false }],
    ["no email", { email: undefined }],
    ["no nonce", { nonce: undefined }],
    ["another sign-in's nonce", { nonce: "somebody-elses" }],
  ])("refuses %s, even when Google signed it", async (_label, claims) => {
    await expect(auth.verifyGoogleToken(token(claims), nonce)).rejects.toThrow(Refused);
  });

  it("refuses a signature that isn't Google's", async () => {
    await expect(auth.verifyGoogleToken(token({}, { key: stranger.privateKey }), nonce)).rejects.toThrow(Refused);
    const [head, , sig] = token().split(".");
    const [, other] = token({ email: "victim@example.com" }).split(".");
    await expect(auth.verifyGoogleToken(`${head}.${other}.${sig}`, nonce)).rejects.toThrow(Refused);
    await expect(auth.verifyGoogleToken(`${head}.${other}.`, nonce)).rejects.toThrow(Refused);
  });

  it("refuses a token that names its own way of being checked", async () => {
    const [, body] = token().split(".");
    await expect(auth.verifyGoogleToken(`${b64({ alg: "none", kid: "k1" })}.${body}.`, nonce)).rejects.toThrow(Refused);
    const text = `${b64({ alg: "HS256", kid: "k1" })}.${body}`;
    const mac = createHmac("sha256", google.publicKey.export({ type: "spki", format: "pem" })).update(text).digest("base64url");
    await expect(auth.verifyGoogleToken(`${text}.${mac}`, nonce)).rejects.toThrow(Refused);
  });

  it.each(["", "garbage", "a.b.c", "..", `${b64(null)}.${b64(null)}.x`])("refuses %j", async (text) => {
    await expect(auth.verifyGoogleToken(text, nonce)).rejects.toThrow(Refused);
  });

  it("refuses a nonce we didn't make, or made too long ago", async () => {
    await expect(auth.verifyGoogleToken(token({ nonce: "made-up" }), "made-up")).rejects.toThrow(Refused);
    const old = auth.newGoogleNonce(Date.now() - 11 * 60_000);
    await expect(auth.verifyGoogleToken(token({ nonce: old }), old)).rejects.toThrow(Refused);
  });

  it("is refused while Google sign-in is off", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    await expect(auth.verifyGoogleToken(token(), nonce)).rejects.toThrow(Refused);
  });
});

describe("Google's keys", () => {
  it("are fetched again for a new key, at most once a minute", async () => {
    vi.useFakeTimers({ now: Date.now(), toFake: ["Date"] });
    await auth.verifyGoogleToken(token(), nonce);
    asked.mockImplementation(async () => Response.json({ keys: [jwk(stranger.publicKey, "k2")] }));
    const next = token({}, { key: stranger.privateKey, head: { kid: "k2" } });
    await expect(auth.verifyGoogleToken(next, nonce)).rejects.toThrow(Refused);
    expect(asked).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 61_000);
    await expect(auth.verifyGoogleToken(next, nonce)).resolves.toMatchObject({ sub: "42" });
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it("that can't be fetched are our problem, not a refusal, and are asked for again", async () => {
    asked.mockRejectedValueOnce(new Error("offline"));
    await expect(auth.verifyGoogleToken(token(), nonce)).rejects.toMatchObject({ code: "google_unreachable" });
    await expect(auth.verifyGoogleToken(token(), nonce)).resolves.toMatchObject({ sub: "42" });
  });

  it("never come from the test stand-in in production", async () => {
    vi.stubEnv("GOOGLE_API_BASE", "http://127.0.0.1:4601/google");
    const { googleUrl } = await import("../google-auth");
    expect(googleUrl("keys")).toBe("http://127.0.0.1:4601/google/keys");
    vi.stubEnv("NODE_ENV", "production");
    expect(googleUrl("keys")).toBe("https://www.googleapis.com/oauth2/v3/certs");
    expect(googleUrl("token")).toBe("https://oauth2.googleapis.com/token");
  });
});
