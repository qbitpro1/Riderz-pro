/**
 * THE CATALOGUE FILTER ENGINE
 *
 * Filtering, sorting, facets and URL mapping over a list of `ShopItem`s.
 * Kept free of any catalogue data so client components can import it without
 * pulling the brand catalogues — and their dealer pricing — into the browser.
 */

import type { CategorySlug, PriceTier } from "@/lib/data/products";
import { DEPARTMENTS, DEPARTMENT_BY_SLUG } from "@/lib/data/taxonomy";
import { BRANDS, type BrandSlug } from "./brands";
import type { Found } from "@/lib/search/engine";
import { searchItems } from "./car-search";
import { TIER_BOUNDS, type ShopAvailability, type MarketplaceBrandKey, type ShopItem } from "./types";
import { SPEAKER_SIZES, SPEAKER_SIZE_LABELS, isSpeakerSize, itemSpeakerSize, type SpeakerSize } from "./speaker-size";

export type BrandKey = BrandSlug | MarketplaceBrandKey;

/* ----------------------------------------------------------------- filters */

export type SortKey = "popular" | "price-asc" | "price-desc" | "rating" | "discount";

export const SORTS: { key: SortKey; label: string }[] = [
  { key: "popular", label: "Most popular" },
  { key: "price-asc", label: "Price: low to high" },
  { key: "price-desc", label: "Price: high to low" },
  { key: "rating", label: "Highest rated" },
  { key: "discount", label: "Biggest discount" },
];

export const AVAILABILITY_LABELS: Record<ShopAvailability, string> = {
  "in-stock": "In stock",
  "made-to-order": "Made to order",
  "coming-soon": "Coming soon",
  "out-of-stock": "Out of stock",
};

export type CatalogFilters = {
  brands: BrandKey[];
  categories: CategorySlug[];
  /** Group slugs within the department. */
  groups: string[];
  subs: string[];
  tiers: PriceTier[];
  /** Price floor in rupees: items with a price at or over it. */
  minPrice: number | null;
  /** Price ceiling in rupees: items with a price at or under it. */
  maxPrice: number | null;
  /** Speaker sizes, read from the product title / code (see speaker-size.ts). */
  sizes: SpeakerSize[];
  availability: ShopAvailability[];
  /** Original Equipment parts only. */
  oe: boolean;
  /** Vehicle model slug from the garage picker. */
  fits: string | null;
  installation: boolean;
  q: string;
  sort: SortKey;
};

export const EMPTY_FILTERS: CatalogFilters = {
  brands: [],
  categories: [],
  groups: [],
  subs: [],
  tiers: [],
  minPrice: null,
  maxPrice: null,
  sizes: [],
  availability: [],
  oe: false,
  fits: null,
  installation: false,
  q: "",
  sort: "popular",
};

/** Every dimension except sort, so "clear all" and the active-chip row agree. */
export function activeFilterCount(f: CatalogFilters): number {
  return (
    f.brands.length +
    f.categories.length +
    f.groups.length +
    f.subs.length +
    f.tiers.length +
    (f.minPrice !== null ? 1 : 0) +
    (f.maxPrice !== null ? 1 : 0) +
    f.sizes.length +
    f.availability.length +
    (f.fits ? 1 : 0) +
    (f.installation ? 1 : 0) +
    (f.oe ? 1 : 0) +
    (f.q.trim() ? 1 : 0)
  );
}

/**
 * A universal part fits everything. An item whose source carries no model list
 * — a made-to-order seat cover, a RECOIL amplifier — is *not* claimed to fit:
 * it drops out of a fitment-filtered view rather than being asserted.
 */
export function itemFits(item: ShopItem, modelSlug: string): boolean {
  return item.fitment.includes("universal") || item.fitment.includes(modelSlug);
}

type Dimension = keyof CatalogFilters;

/** What the search words find in this list, kept while the shopper changes the other filters. */
const lastSearch = new WeakMap<ShopItem[], { q: string; found: Found<ShopItem> }>();
export function searchIn<T extends ShopItem>(items: T[], q: string): Found<T> {
  let last = lastSearch.get(items);
  if (last?.q !== q) lastSearch.set(items, (last = { q, found: searchItems(items, q) }));
  return last!.found as Found<T>;
}

/** Applies every filter except the search words and the named dimension — the basis of facet counts. */
function matches(item: ShopItem, f: CatalogFilters, except?: Dimension): boolean {
  if (except !== "brands" && f.brands.length && !f.brands.includes(item.brand)) return false;
  if (except !== "categories" && f.categories.length && !f.categories.includes(item.category)) return false;
  if (except !== "groups" && f.groups.length && !f.groups.includes(item.group)) return false;
  if (except !== "oe" && f.oe && !item.oe) return false;
  if (except !== "subs" && f.subs.length && !f.subs.includes(item.sub)) return false;
  if (except !== "tiers" && f.tiers.length && (item.tier === null || !item.buyable || !f.tiers.includes(item.tier))) return false;
  if (except !== "minPrice" && f.minPrice !== null && (item.price === null || !item.buyable || item.price < f.minPrice)) return false;
  if (except !== "maxPrice" && f.maxPrice !== null && (item.price === null || !item.buyable || item.price > f.maxPrice)) return false;
  if (except !== "sizes" && f.sizes.length) {
    const size = itemSpeakerSize(item);
    if (size === null || !f.sizes.includes(size)) return false;
  }
  if (except !== "availability" && f.availability.length && !f.availability.includes(item.availability)) return false;
  if (except !== "fits" && f.fits && !itemFits(item, f.fits)) return false;
  if (except !== "installation" && f.installation && !item.installation) return false;
  return true;
}

function discountPct(i: ShopItem): number {
  if (!i.buyable || !i.price || !i.mrp || i.mrp <= i.price) return 0;
  return (i.mrp - i.price) / i.mrp;
}

/** Sorts nulls last regardless of direction, so "no price" never leads the grid. */
function byPrice(dir: 1 | -1) {
  return (a: ShopItem, b: ShopItem) => {
    if (a.price === null || !a.buyable) return 1;
    if (b.price === null || !b.buyable) return -1;
    return (a.price - b.price) * dir;
  };
}

/** Products that can be added to the cart now come before "Coming soon" and unpriced ones. */
const buyableFirst = (a: ShopItem, b: ShopItem) => Number(b.buyable && b.price !== null) - Number(a.buyable && a.price !== null);

export function sortItems<T extends ShopItem>(items: T[], sort: SortKey): T[] {
  const out = [...items];
  switch (sort) {
    case "price-asc":
      return out.sort(byPrice(1));
    case "price-desc":
      return out.sort(byPrice(-1));
    case "rating":
      return out.sort((a, b) => buyableFirst(a, b) || (b.rating ?? -1) - (a.rating ?? -1) || (b.reviews ?? 0) - (a.reviews ?? 0));
    case "discount":
      return out.sort((a, b) => buyableFirst(a, b) || discountPct(b) - discountPct(a));
    default:
      // What can be bought today first (while only covers are on sale, the covers lead), then
      // bestsellers, then genuinely reviewed products, then everything else in catalogue order,
      // which keeps each brand's own ordering intact.
      return out.sort(
        (a, b) =>
          buyableFirst(a, b) ||
          Number(b.bestseller) - Number(a.bestseller) ||
          Number(a.availability === "coming-soon") - Number(b.availability === "coming-soon") ||
          (b.reviews ?? 0) - (a.reviews ?? 0),
      );
  }
}

export function filterCatalog<T extends ShopItem>(items: T[], f: CatalogFilters): T[] {
  const q = f.q.trim();
  const kept = (q ? searchIn(items, q).items : items).filter((i) => matches(i, f));
  // A search has its own best order.
  return q && f.sort === "popular" ? kept : sortItems(kept, f.sort);
}

/* ------------------------------------------------------------------ facets */

export type Facet<T extends string> = { value: T; label: string; count: number };

export type CatalogFacets = {
  brands: Facet<BrandKey>[];
  categories: Facet<CategorySlug>[];
  /** Groups of the one department in view; empty when the view spans departments. */
  groups: Facet<string>[];
  subs: Facet<string>[];
  tiers: Facet<PriceTier>[];
  availability: Facet<ShopAvailability>[];
  /** Speaker sizes stated by the items in view, in the standard order. */
  sizes: Facet<SpeakerSize>[];
  installation: number;
  /** Original Equipment items in the current view. */
  oe: number;
  fits: number;
};

export const TIER_LABELS: Record<PriceTier, string> = {
  value: `Under ₹${TIER_BOUNDS.value[1].toLocaleString("en-IN")}`,
  mid: "₹5,000 – ₹25,000",
  premium: "₹25,000 +",
};

/** A card counts for all the products behind it, or for one when a car is chosen. */
const weight = (i: ShopItem, f: CatalogFilters): number => (f.fits ? 1 : (i.family?.members ?? 1));

function count<T extends string>(
  items: ShopItem[],
  f: CatalogFilters,
  dimension: Dimension,
  pick: (i: ShopItem) => T | null,
  label: (v: T) => string,
  order?: T[],
): Facet<T>[] {
  const counts = new Map<T, number>();
  for (const i of items) {
    if (!matches(i, f, dimension)) continue;
    const v = pick(i);
    if (v === null) continue;
    counts.set(v, (counts.get(v) ?? 0) + weight(i, f));
  }
  const out = [...counts.entries()].map(([value, n]) => ({ value, label: label(value), count: n }));
  if (order) return out.sort((a, b) => order.indexOf(a.value) - order.indexOf(b.value));
  return out.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/**
 * Counts are computed per dimension with that dimension's own selection
 * ignored, so ticking "RECOIL" doesn't zero out every other brand's count —
 * you can still see how many Autoform products you'd get by adding it.
 */
/** Brands and categories are shown by their own name, never by their slug. */
export const brandName = (slug: BrandKey): string => BRANDS.find((b) => b.slug === slug)?.name ?? slug;
export const categoryName = (slug: CategorySlug): string => DEPARTMENT_BY_SLUG[slug]?.name ?? slug;

/** Group names are only unique within a department, so groups are faceted for one department at a time. */
function groupFacets(items: ShopItem[], f: CatalogFilters): Facet<string>[] {
  if (f.categories.length !== 1) return [];
  const dept = DEPARTMENT_BY_SLUG[f.categories[0]];
  if (!dept) return [];
  const names = new Map(dept.groups.map((g) => [g.slug, g.name]));
  return count<string>(items, f, "groups", (i) => i.group, (v) => names.get(v) ?? v, dept.groups.map((g) => g.slug));
}

/** Label for a brand key: the registry name for house brands, the seller's own brand text for marketplace ones. */
export function brandLabel(items: ShopItem[]): (key: BrandKey) => string {
  const own = new Map<string, string>();
  for (const i of items) if (i.brand.startsWith("mp-")) own.set(i.brand, i.brandName);
  return (key) => own.get(key) ?? brandName(key);
}

export function facetsFor(all: ShopItem[], f: CatalogFilters): CatalogFacets {
  const q = f.q.trim();
  const items = q ? searchIn(all, q).items : all;
  return {
    brands: count<BrandKey>(items, f, "brands", (i) => i.brand, brandLabel(items)),
    categories: count<CategorySlug>(
      items,
      f,
      "categories",
      (i) => i.category,
      categoryName,
      DEPARTMENTS.map((d) => d.slug),
    ),
    groups: groupFacets(items, f),
    subs: count<string>(items, f, "subs", (i) => i.sub, (v) => v),
    tiers: count<PriceTier>(items, f, "tiers", (i) => i.tier, (v) => TIER_LABELS[v], ["value", "mid", "premium"]),
    availability: count<ShopAvailability>(
      items,
      f,
      "availability",
      (i) => i.availability,
      (v) => AVAILABILITY_LABELS[v],
      ["in-stock", "made-to-order", "coming-soon", "out-of-stock"],
    ),
    sizes: count<SpeakerSize>(items, f, "sizes", itemSpeakerSize, (v) => SPEAKER_SIZE_LABELS[v], [...SPEAKER_SIZES]),
    installation: items.reduce((n, i) => n + (i.installation && matches(i, f, "installation") ? weight(i, f) : 0), 0),
    oe: items.reduce((n, i) => n + (i.oe && matches(i, f, "oe") ? weight(i, f) : 0), 0),
    fits: f.fits ? items.filter((i) => itemFits(i, f.fits!) && matches(i, f, "fits")).length : 0,
  };
}

/* ------------------------------------------------------------- URL mapping */

/**
 * Filters round-trip through the query string so a filtered view is a real,
 * shareable URL — `/shop?brand=recoil&category=multimedia` is what "search by brand"
 * links to from anywhere in the site.
 */
export type CatalogQuery = Record<string, string | string[] | undefined>;

const list = (v: string | string[] | undefined): string[] =>
  v === undefined ? [] : (Array.isArray(v) ? v : v.split(",")).map((s) => s.trim()).filter(Boolean);

function parseMax(v: string | string[] | undefined): number | null {
  const n = typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

export function filtersFromQuery(query: CatalogQuery): CatalogFilters {
  const brandSlugs = new Set(BRANDS.map((b) => b.slug as string));
  const categorySlugs = new Set(DEPARTMENTS.map((d) => d.slug as string));
  const sort = typeof query.sort === "string" ? query.sort : "";

  return {
    // A brand that got a page of its own keeps its old links: mp-accufit → accufit.
    brands: list(query.brand).map((b) => (b.startsWith("mp-") && brandSlugs.has(b.slice(3)) ? b.slice(3) : b)).filter((b) => brandSlugs.has(b) || /^mp-[a-z0-9-]{1,60}$/.test(b)) as BrandKey[],
    categories: list(query.category).filter((c) => categorySlugs.has(c)) as CategorySlug[],
    groups: list(query.group),
    subs: list(query.sub),
    tiers: list(query.tier).filter((t): t is PriceTier => t === "value" || t === "mid" || t === "premium"),
    minPrice: parseMax(query.min),
    maxPrice: parseMax(query.max),
    sizes: list(query.size).filter(isSpeakerSize),
    availability: list(query.stock).filter(
      (a): a is ShopAvailability => a === "in-stock" || a === "made-to-order" || a === "coming-soon" || a === "out-of-stock",
    ),
    oe: query.oe === "1",
    fits: typeof query.fits === "string" && query.fits ? query.fits : null,
    installation: query.install === "1",
    q: typeof query.q === "string" ? query.q : "",
    sort: SORTS.some((s) => s.key === sort) ? (sort as SortKey) : "popular",
  };
}

export function queryFromFilters(f: CatalogFilters): string {
  const p = new URLSearchParams();
  if (f.brands.length) p.set("brand", f.brands.join(","));
  if (f.categories.length) p.set("category", f.categories.join(","));
  if (f.groups.length) p.set("group", f.groups.join(","));
  if (f.oe) p.set("oe", "1");
  if (f.subs.length) p.set("sub", f.subs.join(","));
  if (f.tiers.length) p.set("tier", f.tiers.join(","));
  if (f.minPrice !== null) p.set("min", String(f.minPrice));
  if (f.maxPrice !== null) p.set("max", String(f.maxPrice));
  if (f.sizes.length) p.set("size", f.sizes.join(","));
  if (f.availability.length) p.set("stock", f.availability.join(","));
  if (f.fits) p.set("fits", f.fits);
  if (f.installation) p.set("install", "1");
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.sort !== "popular") p.set("sort", f.sort);
  return p.toString();
}
