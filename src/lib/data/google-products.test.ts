import { describe, expect, it, vi } from "vitest";
import type { ProductDetail } from "@/lib/store/types";
import { googleId, googleProductsXml, listable } from "./google-products";

vi.mock("server-only", () => ({}));

const photo = { kind: "remote" as const, src: "/media/x.webp", alt: "", fit: "contain" as const, tone: "light" as const };
const product = (over: Partial<ProductDetail>): ProductDetail => ({
  slug: "x", brand: "recoil", brandName: "RECOIL", title: "X", code: "X-1", department: "multimedia", group: "speakers", groupName: "Speakers",
  price: 999, mrp: 1999, priceFrom: false, availability: "in-stock", stock: 10, images: [photo], options: [],
  summary: "A speaker.", highlights: [], specs: [], fitment: [], installation: null, warranty: null, delivery: null, rating: null, reviews: null, bestseller: false, oe: false, source: null, indexable: true, ...over,
});
const cover = (colour: string, over: Partial<ProductDetail> = {}) =>
  product({ slug: `creta-${colour.toLowerCase()}`, brand: "riderzpro", brandName: "Riderzpro", department: "covers-guards", group: "exterior", groupName: "Exterior", title: `Riderzpro Car Body Cover for Creta — ${colour}`, variant: { family: "riderzpro-car-body-cover", familyName: "Riderzpro Car Body Cover", car: "Creta", colour }, ...over });

describe("the product file for Google", () => {
  it("lists only what can be bought now or later, with a real photo", () => {
    expect(listable(product({}))).toBe(true);
    expect(listable(product({ availability: "out-of-stock" }))).toBe(true);
    for (const over of [{ price: null }, { price: 0 }, { indexable: false }, { images: [] }, { availability: "coming-soon" as const }, { availability: "made-to-order" as const }, { images: [{ ...photo, src: "/a.svg" }] }, { images: [{ kind: "media" as const, key: "x" as never, alt: "" }] }])
      expect(listable(product(over)), JSON.stringify(over)).toBe(false);
  });
  it("puts covers first and groups the colours of one car", () => {
    const covers = [cover("Silver"), cover("Black", { availability: "out-of-stock" }), cover("Grey", { price: null })];
    const { body, count } = googleProductsXml([product({}), ...covers], new Map([["riderzpro-car-body-cover", covers]]));
    expect(count).toBe(3);
    expect(body.indexOf("creta-silver")).toBeLessThan(body.indexOf("<g:brand>RECOIL"));
    expect(body.match(/<g:item_group_id>riderzpro-car-body-cover-creta</g)).toHaveLength(2);
    expect(body).toContain("<g:price>999 INR</g:price>");
    expect(body).toContain("<g:availability>out_of_stock</g:availability>");
    expect(body).toContain("<g:link>https://riderzpro.com/products/creta-silver</g:link>");
    expect(body).toContain("<g:product_type>Covers &amp; Guards &gt; Car Covers</g:product_type>");
    expect(body.match(/<g:identifier_exists>no</g)).toHaveLength(2);
    expect(body.match(/<g:mpn>X-1</g)).toHaveLength(1);
  });
  it("escapes text and keeps IDs short, stable and different", () => {
    expect(googleProductsXml([product({ title: 'A & B <10"\u0007' })], new Map()).body).toContain("<g:title>A &amp; B &lt;10&quot;</g:title>");
    const long = "a".repeat(60);
    expect(googleId(long)).toHaveLength(50);
    expect(googleId(long)).toBe(googleId(long));
    expect(googleId(`${long}b`)).not.toBe(googleId(long));
    expect(googleId("short")).toBe("short");
  });
});
