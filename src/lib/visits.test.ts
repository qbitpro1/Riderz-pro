import { describe, expect, it } from "vitest";
import { countedPath, deviceOf, isBot, sourceOf } from "./visits";

describe("counting visits", () => {
  it("keeps nothing private in the address", () => {
    expect(countedPath("/products/car-cover?x=1")).toBe("/products/car-cover");
    expect(countedPath("/account/new-password/abc")).toBe("/account");
    expect(countedPath("/account/orders/RZP-ABC123")).toBe("/account");
    for (const p of ["/admin", "/admin/orders", "/vendor/dashboard", "/store/x", "/rider", "//evil", "/<script>"]) expect(countedPath(p), p).toBeNull();
  });
  it("names where a visit came from", () => {
    expect(sourceOf("", "riderzpro.com")).toBe("Direct");
    expect(sourceOf("https://www.google.co.in/", "riderzpro.com")).toBe("Google");
    expect(sourceOf("https://gemini.google.com/x", "riderzpro.com")).toBe("AI assistants");
    expect(sourceOf("https://l.instagram.com/?u=1", "riderzpro.com")).toBe("Instagram");
    expect(sourceOf("https://www.riderzpro.com/shop", "riderzpro.com")).toBeNull();
    expect(sourceOf("https://blog.example.org/a?b=c", "riderzpro.com")).toBe("blog.example.org");
  });
  it("tells people from bots and phones from computers", () => {
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(true);
    const phone = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36";
    expect(isBot(phone)).toBe(false);
    expect(deviceOf(phone)).toBe("phone");
    expect(deviceOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15")).toBe("computer");
  });
});
