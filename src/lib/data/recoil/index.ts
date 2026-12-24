// Carries the dealer price (`dp`): importing this from a client component fails the build.
import "server-only";

import raw from "./catalog.generated.json";

/* --------------------------------------------------------------- types */

export type VerificationStatus = "READY" | "NEEDS_REVIEW" | "MISSING_DATA" | "COMING_SOON";
export type ProductStatus = "ACTIVE" | "COMING_SOON" | "DISCONTINUED";

export type CatalogImage = {
  url: string;
  type: string;
  alt: string;
  source: string;
  sourceLabel: string;
  sourceUrl: string;
  sku: string;
  accessedAt: string | null;
  usage: string;
  verified: boolean;
};

export type ManufacturerRef = {
  matchTier: string;
  title: string;
  titleIsProse: boolean;
  url: string;
  source: string;
  sourceLabel: string;
  categories: string[];
  description: string | null;
  shortDescription: string | null;
  alternates: { title: string; url: string; source: string }[];
};

/**
 * The full record, including the confidential dealer price. Server-side only —
 * pass `toPublic()` output across any boundary that reaches the browser.
 */
export type CatalogProduct = {
  sku: string;
  printedSku: string;
  slug: string;
  brand: "RECOIL";
  category: string;
  subcategory: string;
  series: string | null;
  productType: string;
  priceListName: string;
  priceListSpecs: string[];
  /** Confidential dealer price. Never rendered. */
  dp: number | null;
  mrp: number | null;
  masterPack: number | null;
  priceListFile: string;
  priceListEdition: string;
  sellingPrice: number | null;
  discountPct: number | null;
  status: ProductStatus;
  manufacturer: ManufacturerRef | null;
  images: CatalogImage[];
  title: string;
  seo: { title: string; metaDescription: string; url: string; keywords: string[] };
  searchTokens: string[];
  flags: string[];
  compatibility: { type: "universal" | "vehicle-specific"; note: string };
  verification: VerificationStatus;
  published: boolean;
};

/** What the storefront is allowed to see. No dealer pricing, no cost data. */
export type PublicProduct = Omit<CatalogProduct, "dp" | "priceListFile">;

export type CatalogSummary = {
  generatedAt: string;
  priceListEdition: string;
  manufacturerMirrorFetchedAt: string | null;
  totals: Record<string, number>;
  flagCounts: Record<string, number>;
  flagMeanings: Record<string, string>;
};

const data = raw as unknown as { summary: CatalogSummary; products: CatalogProduct[] };

/* ------------------------------------------------------------- catalogue */

/** Every imported row, including everything in the verification queue. */
export const ALL_PRODUCTS: CatalogProduct[] = data.products;
export const CATALOG_SUMMARY: CatalogSummary = data.summary;

/** Storefront-visible products: verified, priced and image-matched. */
export const PRODUCTS: CatalogProduct[] = ALL_PRODUCTS.filter((p) => p.published);

/** Held back from sale but shown as upcoming. */
export const COMING_SOON: CatalogProduct[] = ALL_PRODUCTS.filter((p) => p.verification === "COMING_SOON");

/** Anything a human still has to look at before it can go live. */
export const VERIFICATION_QUEUE: CatalogProduct[] = ALL_PRODUCTS.filter(
  (p) => p.verification === "NEEDS_REVIEW" || p.verification === "MISSING_DATA",
);

export function toPublic(p: CatalogProduct): PublicProduct {
  const { dp: _dp, priceListFile: _file, ...rest } = p;
  return rest;
}

export function getBySlug(slug: string): CatalogProduct | undefined {
  return ALL_PRODUCTS.find((p) => p.slug === slug);
}

export function getBySku(sku: string): CatalogProduct | undefined {
  const key = sku.toUpperCase().replace(/\s+/g, "");
  return ALL_PRODUCTS.find((p) => p.sku.toUpperCase().replace(/\s+/g, "") === key);
}

/* ------------------------------------------------------------ categories */

export type CategoryNode = {
  name: string;
  slug: string;
  group: "CAR AUDIO" | "INSTALLATION";
  count: number;
  subcategories: { name: string; slug: string; count: number }[];
};

const AUDIO_CATEGORIES = new Set(["Amplifiers", "Speakers", "Subwoofers", "Processors", "Marine", "Soundbars", "Two Wheeler"]);

export const catSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export const CATEGORIES: CategoryNode[] = (() => {
  const byCategory = new Map<string, CatalogProduct[]>();
  for (const p of PRODUCTS.concat(COMING_SOON)) {
    if (!byCategory.has(p.category)) byCategory.set(p.category, []);
    byCategory.get(p.category)!.push(p);
  }
  return [...byCategory.entries()]
    .map(([name, items]) => {
      const subs = new Map<string, number>();
      for (const p of items) subs.set(p.subcategory, (subs.get(p.subcategory) ?? 0) + 1);
      return {
        name,
        slug: catSlug(name),
        group: AUDIO_CATEGORIES.has(name) ? ("CAR AUDIO" as const) : ("INSTALLATION" as const),
        count: items.length,
        subcategories: [...subs.entries()]
          .map(([sub, count]) => ({ name: sub, slug: catSlug(sub), count }))
          .sort((a, b) => b.count - a.count),
      };
    })
    .sort((a, b) => b.count - a.count);
})();

export function getCategory(slug: string): CategoryNode | undefined {
  return CATEGORIES.find((c) => c.slug === slug);
}

export function productsInCategory(slug: string): CatalogProduct[] {
  const cat = getCategory(slug);
  if (!cat) return [];
  return PRODUCTS.concat(COMING_SOON).filter((p) => p.category === cat.name);
}

/* ---------------------------------------------------------------- search */

/* -------------------------------------------------------------- compare */

/* ------------------------------------------------- complete your build */

export const FEATURED_SKUS = ["SPL4200.4", "SAM365", "S810", "PW12D4", "XLBK", "RX65"];
export const FEATURED: CatalogProduct[] = FEATURED_SKUS.map((s) => getBySku(s)).filter(
  (p): p is CatalogProduct => Boolean(p),
);
