import { describe, expect, it } from "vitest";
import { EMPTY_FILTERS, facetsFor, filterCatalog, filtersFromQuery } from "./filters";
import { PAGE, listingOf, viewOf } from "./listing";
import type { ShopItem } from "./types";

const item = (n: number, over: Partial<ShopItem> = {}): ShopItem => ({
  id: `riderzpro:p${n}`, brand: "riderzpro", brandName: "Riderzpro", slug: `p${n}`, href: `/products/p${n}`, hasOptions: false, title: `Product ${n}`, code: `C${n}`,
  category: "interior", group: "mats", oe: false, sub: "Mats", price: 100 + n, mrp: null, priceFrom: false, tier: "value", image: { kind: "none" }, rating: null, reviews: null,
  fitment: ["universal"], availability: "in-stock", buyable: true, installation: false, bestseller: false, badges: [], keywords: n % 2 ? "odd rubber" : "even carpet", ...over,
});
const items = Array.from({ length: 60 }, (_, n) => item(n));

describe("the first page of a listing", () => {
  it("is exactly what the browser shows once it has the whole list", () => {
    for (const q of [{}, { sort: "price-desc" }, { q: "rubber" }, { min: "120", max: "140" }, { q: "nothing like it" }]) {
      const f = filtersFromQuery(q);
      const first = listingOf("shop", items, f);
      const whole = viewOf(items, f);
      expect(first.items.map((i) => i.id)).toEqual(whole.items.slice(0, PAGE).map((i) => i.id));
      expect(first.items.length).toBeLessThanOrEqual(PAGE);
      expect([first.count, first.products, first.allProducts, first.facets, first.priceBounds]).toEqual([whole.count, whole.products, whole.allProducts, whole.facets, whole.priceBounds]);
      expect(whole.items).toEqual(filterCatalog(items, f));
      expect(whole.facets).toEqual(facetsFor(items, f));
    }
  });

  it("leaves out what only filtering needs", () => {
    const byCar = { thar: { slug: "cover-thar", href: "/products/cover-thar", price: 50, mrp: null, image: { kind: "none" as const }, buyable: true, availability: "in-stock" as const } };
    const cover = item(99, { fitment: ["thar"], family: { cars: 1, colours: 1, colour: "Black", byCar } });
    const [card] = listingOf("shop", [cover], EMPTY_FILTERS).items;
    expect(card!.keywords).toBe("");
    expect(card!.family).toEqual({ cars: 1, colours: 1, colour: "Black" });
    // With a car in the address the card already is that car's product.
    expect(listingOf("shop", [cover], { ...EMPTY_FILTERS, fits: "thar" }).items[0]).toMatchObject({ slug: "cover-thar", price: 50 });
  });

  it("counts the products behind a card, and one for a chosen car", () => {
    const flaps = item(1, { brand: "accufit", fitment: ["thar", "creta"], family: { cars: 184, colours: 1, colour: null, members: 184 } });
    const list = [flaps, item(2)];
    const all = listingOf("shop", list, EMPTY_FILTERS);
    expect([all.count, all.products, all.allProducts]).toEqual([2, 185, 185]);
    expect(all.facets.brands.find((b) => b.value === "accufit")?.count).toBe(184);
    expect(listingOf("shop", list, { ...EMPTY_FILTERS, fits: "thar" }).products).toBe(2);
  });

  it("names a chosen brand even when it is a seller's own", () => {
    const own = item(1, { brand: "mp-acme", brandName: "Acme Mats" });
    expect(listingOf("shop", [own], filtersFromQuery({ brand: "mp-acme" })).brandNames).toEqual({ "mp-acme": "Acme Mats" });
  });
});
