import { describe, expect, it } from "vitest";
import { readSearch } from "@/lib/search/engine";
import { searchItems } from "../car-search";
import type { ShopItem } from "../types";

const item = (title: string, over: Partial<ShopItem> = {}) =>
  ({ title, code: null, brandName: "Riderzpro", sub: "", category: "covers-guards", keywords: "", fitment: [], buyable: false, ...over }) as ShopItem;

const cover = item("All-Weather Body Cover", { fitment: ["swift", "thar"], buyable: true });
const bikeCover = item("Bike Cover", { buyable: true });
const seat = item("Leatherette Seat Covers", { category: "interior", fitment: ["swift"] });
const mats = item("7D Floor Mats", { category: "interior", fitment: ["universal"] });
const roxx = item("LLM MATS THAR ROXX", { category: "interior" });
const amp = item("4 Channel Amplifier", { category: "multimedia", code: "SPL-4200", brandName: "RECOIL" });
const all = [seat, mats, roxx, amp, cover, bikeCover];
const titles = (q: string) => searchItems(all, q).items.map((i) => i.title);

describe("readSearch", () => {
  it("finds the car, longest name first, and drops its make", () => {
    expect(readSearch("Mahindra Thar Roxx mats")).toMatchObject({ car: "thar-roxx", words: ["mats"] });
    expect(readSearch("thar mats")).toMatchObject({ car: "thar", words: ["mats"] });
    expect(readSearch("body cover")).toMatchObject({ car: null, words: ["body", "cover"] });
  });
  it("does not see a car inside another word", () => {
    expect(readSearch("swiftly").car).toBeNull();
  });
});

describe("searchItems", () => {
  it("finds covers that fit the named car, what can be bought first", () => {
    expect(titles("swift car cover")).toEqual(["All-Weather Body Cover", "Leatherette Seat Covers"]);
  });
  it("gives everything for a car: what fits it first, then what only names it", () => {
    expect(titles("thar accessories")).toEqual(["All-Weather Body Cover", "7D Floor Mats", "LLM MATS THAR ROXX"]);
  });
  it("needs every telling word", () => {
    expect(titles("bike cover")).toEqual(["Bike Cover"]);
    expect(titles("recoil amplifier")).toEqual(["4 Channel Amplifier"]);
    expect(titles("purple elephant")).toEqual([]);
  });
  it("finds a model number however it is written, and a product that names a car without listing it", () => {
    expect(titles("spl 4200")).toEqual(["4 Channel Amplifier"]);
    expect(titles("thar roxx mats")).toContain("LLM MATS THAR ROXX");
  });
});
