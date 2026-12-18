/**
 * WHAT CAN BE BOUGHT ON THE WEBSITE RIGHT NOW (owner, 19 Nov 2026)
 *
 * Only car and bike covers are in stock (bike covers added 12 Dec 2026). Every other product of
 * Riderzpro's own shows "Coming soon" on the website and can't be bought: no add-to-cart or buy
 * button, and the server refuses it in an order. Prices and pages stay visible.
 *
 * When more stock arrives, set ONLY_CAR_COVERS_ON_SALE to false (everything goes back to its own
 * stock and availability).
 *
 * Sellers' products follow the owner's "Covers only" switch instead (Admin → Product approvals,
 * stored in site_settings, read with sellerCoversOnly() in src/lib/server/site-settings.ts), so the
 * owner opens or closes sellers' sales without a deploy: see sellerOnSaleNow. Sellers' Offline
 * Store screens are not affected by either.
 */
export const ONLY_CAR_COVERS_ON_SALE = true;

/** A car, body or bike cover: Covers & Guards → Exterior, named or typed as one. */
export function isCarCover(p: { department: string; group: string; sub?: string | null; title: string }): boolean {
  if (p.department !== "covers-guards" || p.group !== "exterior") return false;
  return /\b(car|body|bike|scooter|two[\s-]*wheeler)[\s-]*covers?\b/i.test(`${p.sub ?? ""} ${p.title}`);
}

/** False for a product held back as "Coming soon" by the rule above. */
export function onSaleNow(p: { department: string; group: string; sub?: string | null; title: string }): boolean {
  return !ONLY_CAR_COVERS_ON_SALE || isCarCover(p);
}

/** False for a seller's product held back as "Coming soon" while the owner's "Covers only" switch is on. */
export function sellerOnSaleNow(coversOnly: boolean, p: { department: string; group: string; sub?: string | null; title: string }): boolean {
  return !coversOnly || isCarCover(p);
}
