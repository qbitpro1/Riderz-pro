import { describe, expect, it, vi } from "vitest";
import { leadSlug } from "@/lib/catalog/family";
import type { ProductDetail } from "@/lib/store/types";
import { organizationLd } from "./seo";
import { fullName, modelMeta, productDescription, productLd } from "./product-ld";

vi.mock("server-only", () => ({}));

const product = (over: Partial<ProductDetail>): ProductDetail => ({
  slug: "x", brand: "riderzpro", brandName: "Riderzpro", title: "X", code: "X-1", department: "covers-guards", group: "exterior", groupName: "Exterior Covers & Guards",
  price: 999, mrp: 1999, priceFrom: false, availability: "in-stock", stock: 10, images: [{ kind: "remote", src: "/media/x.webp", alt: "", fit: "contain", tone: "light" }], options: [],
  summary: "A cover.", highlights: [], specs: [], fitment: [], installation: null, warranty: null, delivery: null, rating: null, reviews: null, bestseller: false, oe: false, source: null, indexable: true, ...over,
});
const cover = (car: string, colour: string, over: Partial<ProductDetail> = {}) =>
  product({ slug: `${car}-${colour}`.toLowerCase(), title: `Riderzpro Car Body Cover for ${car} — ${colour}`, code: `${car}-${colour}`, variant: { family: "riderzpro-car-body-cover", familyName: "Riderzpro Car Body Cover", car, colour }, ...over });

const members = [cover("Creta", "Black"), cover("Creta", "Silver", { price: 873 }), cover("Thar", "Grey"), cover("Thar", "Black", { indexable: false }), cover("Creta", "Grey", { stock: 0, availability: "out-of-stock" })];
type Ld = Record<string, unknown> & { hasVariant: Record<string, unknown>[]; offers: Record<string, unknown> };

describe("one search page per car", () => {
  it("is the silver cover, else the first; stock and price don't change it", () => {
    for (const m of members.filter((x) => x.variant!.car === "Creta")) expect(leadSlug(members, m)).toBe("creta-silver");
    expect(leadSlug(members, members[2])).toBe("thar-grey");
    expect(leadSlug([], product({ slug: "plain" })), "a product without colours stands for itself").toBe("plain");
    expect(leadSlug(members, members[3]), "a held-back page never points elsewhere").toBe("thar-black");
  });
  it("names the model and its colours, and only that page does", () => {
    expect(modelMeta(members[1], members)).toMatchObject({ title: "Car Body Cover for Creta: 3 Colours", description: expect.stringContaining("in black, silver and grey.") });
    expect(modelMeta(members[0], members)).toBeNull();
    expect(modelMeta(members[2], members), "one colour: its own title").toBeNull();
  });
});

describe("product structured data", () => {
  it("groups the colours of one car: this one in full, the others by address (Google's multi-page form)", () => {
    const ld = productLd(members[0], members) as Ld;
    expect(ld).toMatchObject({ "@type": "ProductGroup", name: "Riderzpro Car Body Cover for Creta", productGroupID: "riderzpro-car-body-cover-creta", variesBy: ["https://schema.org/color"] });
    expect(ld).not.toHaveProperty("url");
    expect(ld.hasVariant[0]).toMatchObject({ "@type": "Product", sku: "Creta-Black", color: "Black", inProductGroupWithID: "riderzpro-car-body-cover-creta", offers: { "@type": "Offer", price: 999, priceCurrency: "INR" } });
    expect(ld.hasVariant.slice(1)).toEqual([{ url: "https://riderzpro.com/products/creta-silver" }, { url: "https://riderzpro.com/products/creta-grey" }]);
    expect(productLd(members[2], members)).toMatchObject({ "@type": "Product" });
  });
  it("offers only what can be bought, at the real price and availability", () => {
    expect(productLd(product({ availability: "coming-soon" }), [])).toBeNull();
    expect(productLd(product({ price: null }), [])).toBeNull();
    expect((productLd(product({ availability: "out-of-stock" }), []) as Ld).offers).toMatchObject({ availability: "https://schema.org/OutOfStock", price: 999 });
    expect((productLd(product({ availability: "made-to-order" }), []) as Ld).offers).toMatchObject({ hasMerchantReturnPolicy: { returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted" } });
    expect(productLd(product({}), [])).not.toHaveProperty("aggregateRating");
  });
  it("gives a range where options change the price", () => {
    const value = (id: string, priceDelta: number, available = true) => ({ id, label: id, priceDelta, mrpDelta: 0, available });
    const d = product({ priceFrom: true, options: [{ id: "rows", name: "Rows", values: [value("2", 0), value("3", 500), value("4", 9000, false)] }] });
    expect((productLd(d, []) as Ld).offers).toMatchObject({ "@type": "AggregateOffer", lowPrice: 999, highPrice: 1499, offerCount: 2 });
  });
});

describe("names and descriptions of products with bare names", () => {
  it("say what the thing is, once", () => {
    expect(fullName(product({ title: "Autoform SPIKE", department: "interior", group: "floor-mats" }))).toBe("Autoform SPIKE Car Floor Mats");
    expect(fullName(product({ title: "7D Luxury Floor Mats", department: "interior", group: "floor-mats" }))).toBe("7D Luxury Floor Mats");
    const amp = product({ title: "Blaupunkt THA 485", code: "THA 485", summary: null, department: "multimedia", group: "amplifiers", highlights: ["Number of channels: 4/2", "www.bis.gov.in"] });
    expect(productDescription(amp)).toBe("Blaupunkt THA 485 Car Amplifier. Number of channels: 4/2. Price, details and delivery at Riderzpro.");
  });
});

it("the shop states its returns and delivery as its policies do", async () => {
  const { SUPPORT_POLICIES } = await import("./policies");
  const org = organizationLd({ freeOver: 2000, fee: 149 });
  expect(JSON.stringify(SUPPORT_POLICIES)).toContain("Same day only");
  expect(org.hasMerchantReturnPolicy.merchantReturnDays).toBe(1);
  expect(org.hasShippingService.shippingConditions.map((c) => c.shippingRate)).toEqual([expect.objectContaining({ value: 0 }), expect.objectContaining({ value: 149 })]);
});
