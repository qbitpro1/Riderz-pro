import { describe, expect, it } from "vitest";
import { studioHidden, withoutHiddenStudio } from "./studio";

describe("studio pages while hidden", () => {
  it("hides the studio pages and their sub-pages, nothing else", () => {
    for (const href of ["/ppf", "/ppf/quote", "/ppf#packages", "/audio", "/audio#stage-1", "/interiors", "https://riderzpro.com/ppf/films"]) {
      expect(studioHidden(href), href).toBe(true);
    }
    for (const href of ["/", "/shop", "/build-audio", "/ppfx", "/garage", "https://riderzpro.com/shop"]) {
      expect(studioHidden(href), href).toBe(false);
    }
  });
  it("filters link lists", () => {
    expect(withoutHiddenStudio([{ href: "/garage" }, { href: "/ppf" }]).map((l) => l.href)).toEqual(["/garage"]);
  });
});
