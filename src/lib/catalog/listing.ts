import { forCar, productCount } from "./family";
import { brandLabel, facetsFor, filterCatalog, searchIn, type BrandKey, type CatalogFacets, type CatalogFilters } from "./filters";
import type { ShopItem } from "./types";

/**
 * WHAT A LISTING PAGE IS SENT WITH
 *
 * Only the products it shows first, and the counts for its filters. The browser fetches the whole
 * list (/api/catalog/list) when the shopper is about to filter, search or see more, and from then on
 * filters by itself. Client-safe.
 */

/** Products shown at first, and added by each "Show more". */
export const PAGE = 24;

/** Lowest and highest price in a listing, for the ends of the price slider. */
export type PriceBounds = { min: number; max: number } | null;

export type ListingView = {
  /** Cards that match the filters. */
  count: number;
  /** Products behind those cards, and in the whole listing: the numbers shoppers read. */
  products: number;
  allProducts: number;
  /** The first of the matching products (all of them, once the browser has the whole list). */
  items: ShopItem[];
  facets: CatalogFacets;
  priceBounds: PriceBounds;
  /** Names of the chosen brands. */
  brandNames: Partial<Record<BrandKey, string>>;
  hasOe: boolean;
  /** The car the search words name: cards show that car's own product. */
  car: string | null;
  /** The search as it was understood, when a typing mistake was put right. */
  corrected: string | null;
  /** Nothing matches the search: what comes closest. */
  close: ShopItem[];
};

/** `list` names the products for /api/catalog/list (src/lib/server/listing.ts). */
export type Listing = ListingView & { list: string };

/** The cheapest and dearest buyable item, rounded outwards. */
function priceBounds(items: ShopItem[]): PriceBounds {
  const prices = items.filter((i) => i.buyable && i.price !== null).map((i) => i.price as number);
  if (prices.length < 2) return null;
  return { min: Math.floor(Math.min(...prices) / 100) * 100, max: Math.ceil(Math.max(...prices) / 100) * 100 };
}

export function viewOf(items: ShopItem[], filters: CatalogFilters): ListingView {
  const matching = filterCatalog(items, filters);
  const label = brandLabel(items);
  const q = filters.q.trim();
  const found = q ? searchIn(items, q) : null;
  return {
    count: matching.length,
    products: productCount(matching, Boolean(filters.fits ?? found?.car)),
    allProducts: productCount(items, Boolean(filters.fits ?? found?.car)),
    items: matching,
    facets: facetsFor(items, filters),
    priceBounds: priceBounds(items),
    brandNames: Object.fromEntries(filters.brands.map((b) => [b, label(b)])),
    hasOe: items.some((i) => i.oe),
    car: found?.car ?? null,
    corrected: found?.corrected ?? null,
    close: found?.close ?? [],
  };
}

/** A card needs neither the words the search box looks in nor the other cars of a listing family. */
function forCard(item: ShopItem): ShopItem {
  const card = { ...item, keywords: "" };
  if (item.family) {
    const { cars, colours, colour, members } = item.family;
    card.family = { cars, colours, colour, members };
  }
  return card;
}

export function listingOf(list: string, items: ShopItem[], filters: CatalogFilters): Listing {
  const view = viewOf(items, filters);
  const card = (i: ShopItem) => forCard(forCar(i, filters.fits ?? view.car));
  return { ...view, list, items: view.items.slice(0, PAGE).map(card), close: view.close.map(card) };
}
