import { afterEach, describe, expect, it, vi } from "vitest";
import { unstable_doesMiddlewareMatch as doesMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

const load = async (on: boolean) => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_STUDIO_SERVICES_LIVE", on ? "true" : "");
  const [studio, { proxy, config }, nav, seo, policies, faq, autoform, audio] = await Promise.all([
    import("./studio"), import("@/proxy"), import("./nav"), import("./seo"), import("./policies"), import("./faq"),
    import("@/lib/autoform/catalog"), import("./recoil/system-builder"),
  ]);
  // What a visitor gets: null where the page itself answers.
  const visit = (path: string) => {
    const url = `https://riderzpro.com${path}`;
    if (!doesMatch({ config, nextConfig: {}, url })) return null;
    const res = proxy(new NextRequest(url));
    const to = res.headers.get("location");
    return to ? `${res.status} ${to.replace("https://riderzpro.com", "")}` : null;
  };
  return { studio, visit, nav, seo, texts: JSON.stringify([policies.SUPPORT_POLICIES, policies.LEGAL_POLICIES, faq.FAQ_GROUPS, autoform.PRICE_NOTES, audio.buildSystem(100_000, "spl").notes]) };
};
afterEach(() => void vi.unstubAllEnvs());

describe("workshop services, off", () => {
  it("sends every page, and all below it, to the shop for now (307)", async () => {
    const { studio, visit } = await load(false);
    for (const [page, shelf] of Object.entries(studio.STUDIO_PATHS)) {
      expect(visit(page), page).toBe(`307 ${shelf}`);
      expect(visit(`${page}/anything/below?x=1`), page).toBe(`307 ${shelf}`);
    }
    for (const page of ["/", "/shop", "/build-audio", "/garage", "/ppfx", "/car-accessories", "/shop/off-roading"]) expect(visit(page), page).toBeNull();
  });
  it("knows a link to them in every form", async () => {
    const { studio } = await load(false);
    for (const href of ["/ppf/quote", "/ppf#packages", "/audio?x=1", "/builds/trail", "https://riderzpro.com/ppf/films"]) expect(studio.studioHidden(href), href).toBe(true);
    for (const href of ["/", "/shop", "/build-audio", "/garage", "https://riderzpro.com/shop"]) expect(studio.studioHidden(href), href).toBe(false);
    expect(studio.studioProduct("stage-1-ecu-remap")).toBe(true);
    expect(studio.studioProduct("2-inch-lift-kit")).toBe(false);
  });
  it("leaves no link and no promise in the menus, landing pages and terms", async () => {
    const { studio, nav, seo, texts } = await load(false);
    expect(nav.SERVICES_NAV.links.map((l) => l.href)).toEqual(["/garage"]);
    expect(seo.SEO_LANDINGS.map((l) => l.slug)).toEqual(["car-accessories"]);
    for (const l of seo.SEO_LANDINGS) for (const x of [l.cta, l.secondary, ...l.links]) expect(x && studio.studioHidden(x.href)).toBe(false);
    expect(texts).not.toMatch(/configurator|larger builds|deposit|modifications that|custom audio|bespoke|installation charges|seeing the car|quoted separately: the box/i);
  });
});

describe("workshop services, on", () => {
  it("has them all back", async () => {
    const { studio, visit, nav, seo, texts } = await load(true);
    for (const page of Object.keys(studio.STUDIO_PATHS)) expect(visit(page), page).toBeNull();
    expect(nav.SERVICES_NAV.links).toHaveLength(8);
    expect(seo.SEO_LANDINGS).toHaveLength(3);
    for (const back of [/configurator/, /bespoke interiors/, /installation charges/, /after seeing the car/]) expect(texts).toMatch(back);
    expect(studio.studioProduct("stage-1-ecu-remap")).toBe(false);
  });
});

describe("the admin gate, which shares the proxy", () => {
  it("still asks for a sign-in", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { visit } = await load(false);
    expect(visit("/admin")).toMatch(/^307 \/admin\/sign-in/);
    expect(visit("/admin/builds")).toMatch(/^307 \/admin\/sign-in/);
  });
});
