import { describe, expect, it } from "vitest";
import { clip, pageTitle } from "./seo";

const shown = (t: ReturnType<typeof pageTitle>) => (typeof t === "string" ? `${t} | Riderzpro` : (t as { absolute: string }).absolute);

it("a long description ends at a word", () => {
  expect(clip("Short one.")).toBe("Short one.");
  const cut = clip("word ".repeat(60));
  expect(cut.length).toBeLessThanOrEqual(160);
  expect(cut).toMatch(/word…$/);
});

describe("page titles", () => {
  it("carry the site's name when there is room, once", () => {
    expect(shown(pageTitle("Track your order"))).toBe("Track your order | Riderzpro");
    expect(shown(pageTitle("Riderzpro Store: Our Own Range"))).toBe("Riderzpro Store: Our Own Range");
  });
  it("fit what a search result shows, end at a word and keep the model number", () => {
    const long = "Multifunctional Audio Tester with Polarity Checker, Signal Generator and Speaker Phase Detector";
    expect(shown(pageTitle(long)).length).toBeLessThanOrEqual(65);
    expect(long.startsWith(shown(pageTitle(long)))).toBe(true);
    expect(shown(pageTitle(long))).toMatch(/\w$/);
    const coded = shown(pageTitle(long, "MAT-01"));
    expect(coded.length).toBeLessThanOrEqual(65);
    expect(coded).toMatch(/ \(MAT-01\)$/);
  });
});
