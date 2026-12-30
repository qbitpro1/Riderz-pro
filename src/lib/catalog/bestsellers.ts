import type { CatalogItem } from "./types";

/**
 * THE OWNER'S CHANGES TO THE BESTSELLERS (30 Dec 2026), on top of the mark each product carries. They apply to
 * the home page, the Bestsellers collection, the badge on the cards and the app alike.
 */

/** Covers are one card per colour, named "Riderzpro Car Body Cover — Silver" (collapseFamilies). */
const ADDED = /^riderzpro car body cover — (silver|jungle camo)$/i;
/** They have no photo yet. */
const TAKEN_OFF = new Set(["recovery-boards-pair", "high-flow-air-filter"]);

export function withBestsellers(items: CatalogItem[]): CatalogItem[] {
  return items.map((i) => {
    const on = ADDED.test(i.title) || (i.bestseller && !TAKEN_OFF.has(i.slug));
    if (on === i.bestseller) return i;
    const badges = i.badges.filter((b) => b !== "Bestseller");
    return { ...i, bestseller: on, badges: on ? ["Bestseller", ...badges] : badges };
  });
}
