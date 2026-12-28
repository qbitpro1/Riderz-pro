import { describe, expect, it } from "vitest";
import { safeNext, signInAgain } from "./types";

describe("safeNext", () => {
  it.each(["/cart", "/products/x?variant=2#photos", "/account/orders"])("keeps %s", (next) => expect(safeNext(next)).toBe(next));
  it.each([
    ["nothing", null],
    ["another site", "https://evil.example"],
    ["another site without its protocol", "//evil.example"],
    ["the same with a backslash", "/\\evil.example"],
    ["the same with a tab, which browsers drop", "/\t/evil.example"],
    ["the same with a line break", "/\n/evil.example"],
    ["the same after a dot", "/.//evil.example"],
    ["the same after a way back", "/x/..//evil.example"],
    ["the API", "/api/account/me"],
    ["the API in a roundabout way", "/x/../api/account/me"],
    ["the sign-in page itself", "/account/sign-in?next=/cart"],
    ["a script", "javascript:alert(1)"],
  ])("goes to the account instead of %s", (_what, next) => expect(safeNext(next)).toBe("/account"));
});

describe("signInAgain", () => {
  it("still goes where the shopper was going", () => {
    expect(signInAgain("google_cancelled", "/cart?a=1")).toBe("/account/sign-in?error=google_cancelled&next=%2Fcart%3Fa%3D1");
    expect(signInAgain("google_cancelled")).toBe("/account/sign-in?error=google_cancelled");
    expect(signInAgain("google_failed", "//evil.example")).toBe("/account/sign-in?error=google_failed");
  });
});
