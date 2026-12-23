/**
 * WHAT SELLERS MAY SELL ON THE WEBSITE RIGHT NOW
 *
 * Other sellers' products follow the owner's "Covers only" switch (Admin → Product approvals, stored in
 * site_settings, read with sellerCoversOnly() in src/lib/server/site-settings.ts): while it is on, only car
 * and bike covers can be bought and the rest show "Coming soon". Their Offline Store screens are not affected.
 *
 * Riderzpro's own products don't follow it: its seller panel says for each one whether it is on sale
 * (catalog_products.sale).
 */

/** A car, body or bike cover: Covers & Guards → Exterior, named or typed as one. */
export function isCarCover(p: { department: string; group: string; sub?: string | null; title: string }): boolean {
  if (p.department !== "covers-guards" || p.group !== "exterior") return false;
  return /\b(car|body|bike|scooter|two[\s-]*wheeler)[\s-]*covers?\b/i.test(`${p.sub ?? ""} ${p.title}`);
}

/** False for a seller's product held back as "Coming soon" while the owner's "Covers only" switch is on. */
export function sellerOnSaleNow(coversOnly: boolean, p: { department: string; group: string; sub?: string | null; title: string }): boolean {
  return !coversOnly || isCarCover(p);
}
