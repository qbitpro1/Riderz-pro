import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { forCar } from "@/lib/catalog/family";
import type { FamilyMember, ShopItem } from "@/lib/catalog/types";
import { CatalogCard } from "../CatalogCard";
import { CatalogQuickAction } from "../CatalogQuickAction";
import { ListingCard } from "../ListingCard";

vi.mock("@/components/cart/CartContext", () => ({ useCart: () => ({ add: () => {} }) }));
vi.mock("@/components/wishlist/WishlistButton", () => ({ WishlistButton: () => null }));

const thar: FamilyMember = { slug: "cover-thar", href: "/sellers/shop/cover-thar", price: 900, mrp: 1200, image: { kind: "none" }, buyable: true, availability: "in-stock" };
const item = (over: Partial<ShopItem> = {}): ShopItem => ({
  id: "mp:cover", brand: "mp-shop", brandName: "Shop", slug: "cover", href: "/sellers/shop/cover", hasOptions: false, title: "Body cover", code: null,
  category: "exterior" as ShopItem["category"], group: "body-covers", oe: false, sub: "Body covers", price: 800, mrp: 1000, priceFrom: false, tier: "value",
  image: { kind: "none" }, rating: null, reviews: null, fitment: ["thar"], availability: "in-stock", buyable: true, installation: false, bestseller: false,
  badges: [], keywords: "", seller: { id: "v1", name: "Shop", slug: "shop" }, ...over,
});
const action = (i: ShopItem) => renderToStaticMarkup(createElement(CatalogQuickAction, { item: i }));
const several = item({ hasOptions: true, priceFrom: true, family: { cars: 2, colours: 1, colour: null, byCar: { thar } } });

describe("a seller's card", () => {
  it("adds a product that has nothing to choose", () => {
    expect(action(item())).toMatch(/<button[^>]*>Add to cart/);
  });

  it("sends the shopper to the page when it stands for several cars or sizes", () => {
    const html = action(several);
    expect(html).toContain("Choose options");
    expect(html).toContain('href="/sellers/shop/cover"');
    expect(html).not.toContain("Add to cart");
  });

  it("opens the chosen car's own product, which may still come in sizes", () => {
    const html = action(forCar(several, "thar"));
    expect(html).toContain("Choose options");
    expect(html).toContain('href="/sellers/shop/cover-thar"');
  });

  it("says Out of stock only when there is none", () => {
    const gone = item({ buyable: false, availability: "out-of-stock" });
    expect(action(gone)).toMatch(/<button[^>]*disabled[^>]*>Out of stock/);
    expect(renderToStaticMarkup(createElement(ListingCard, { item: gone }))).toContain("Out of stock");
  });

  it("held back as Coming soon is never called out of stock", () => {
    const held = item({ buyable: false, availability: "coming-soon" });
    expect(action(held)).toMatch(/<a [^>]*>View details/);
    for (const card of [ListingCard, CatalogCard]) {
      const html = renderToStaticMarkup(createElement(card, { item: held }));
      expect(html).toContain("Coming soon");
      expect(html).not.toContain("Out of stock");
    }
  });
});

it("Riderzpro's own card is unchanged: choose, add, or look", () => {
  expect(action(item({ seller: undefined, hasOptions: true }))).toContain("Choose options");
  expect(action(item({ seller: undefined }))).toContain("Add to cart");
  expect(action(item({ seller: undefined, buyable: false, availability: "coming-soon" }))).toContain("View details");
});
