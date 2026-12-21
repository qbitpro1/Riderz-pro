import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { profileFromIdToken, GoogleSignInError } = await import("../google-auth");

const CLIENT = "123.apps.googleusercontent.com";
const NOW = Date.UTC(2026, 11, 21);
const token = (claims: Record<string, unknown>) =>
  `x.${Buffer.from(JSON.stringify({ iss: "https://accounts.google.com", aud: CLIENT, exp: NOW / 1000 + 600, email: "Rider@Example.com", email_verified: true, name: "A Rider", sub: "42", ...claims })).toString("base64url")}.sig`;

describe("profileFromIdToken", () => {
  it("returns the verified email in lower case and the name", () => {
    expect(profileFromIdToken(token({}), CLIENT, NOW)).toEqual({ email: "rider@example.com", name: "A Rider", sub: "42" });
  });
  it.each([
    ["another issuer", { iss: "https://evil.example" }],
    ["another site's client", { aud: "other.apps.googleusercontent.com" }],
    ["an expired token", { exp: NOW / 1000 - 3600 }],
    ["an unverified email", { email_verified: false }],
    ["no email", { email: "" }],
  ])("refuses %s", (_label, claims) => {
    expect(() => profileFromIdToken(token(claims), CLIENT, NOW)).toThrow(GoogleSignInError);
  });
  it("refuses garbage", () => {
    expect(() => profileFromIdToken("not-a-token", CLIENT, NOW)).toThrow(GoogleSignInError);
  });
});
