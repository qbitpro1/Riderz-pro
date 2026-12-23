/**
 * SITE SEARCH — MATCHING
 *
 * The shapes the search panel works with; how a search is read and matched is in `./engine`. Holds no catalogue
 * data: the index itself is built server-side in `./index` and fetched by the
 * panel from `/search-index.json`, so nothing confidential reaches the browser.
 */

import { search, type Doc } from "./engine";

export type SearchKind =
  | "Car"
  | "Product"
  | "Category"
  | "Service"
  | "Build"
  | "My Car"
  | "Brand"
  | "RECOIL"
  | "Autoform";

export type SearchEntry = {
  id: string;
  kind: SearchKind;
  title: string;
  meta: string;
  href: string;
  keywords: string;
  /** A product that can be bought now; ranks above "Coming soon" ones that match as well. */
  buyable?: boolean;
  /** Model number. */
  code?: string;
  /** Fits every car. */
  fitsAll?: boolean;
};

/** Brand shortcuts for the search panel — name, destination and product count. */
export type SearchBrand = { slug: string; name: string; href: string; count: number };

export type SearchIndex = { entries: SearchEntry[]; brands: SearchBrand[]; suggestions: string[] };

export function norm(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

/** Offered before anything is typed. Shown only while they find something that can be bought (suggestionsFor). */
export const SEARCH_SUGGESTIONS = [
  "Car cover",
  "Bike cover",
  "Floor mats",
  "Seat covers",
  "Thar accessories",
  "Creta accessories",
  "Fortuner lift kit",
  "SPL4200",
  "4 channel amplifier",
  "6.5 midrange",
  "Android head unit",
  "Dash cam",
  "Ambient lighting",
  "Sound deadening",
];

const docOf = (e: SearchEntry): Doc => ({
  main: e.title,
  type: e.meta.split(" · ").at(-1),
  shelf: "",
  text: e.keywords,
  code: e.code,
  fitment: e.fitsAll ? ["universal"] : [],
  buyable: e.buyable ?? false,
  // A car's page answers "thar", a brand's its name, a department "lighting": above single products.
  boost: e.kind === "My Car" ? 700 : e.kind === "Brand" ? 900 : e.kind === "Category" ? 500 : 0,
});

/** The panel's results: products and pages alike, by the same rules as the shop (./engine). */
export function searchAll(index: SearchEntry[], query: string, limit = 8): { results: SearchEntry[]; close: SearchEntry[]; corrected: string | null } {
  if (query.trim().length < 2) return { results: [], close: [], corrected: null };
  const found = search(index, query, docOf);
  return { results: found.items.slice(0, limit), close: found.close.slice(0, 4), corrected: found.corrected };
}
