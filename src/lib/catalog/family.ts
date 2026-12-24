import { tierFor, type FamilyMember } from "./types";

/** What a listing's models are, going by its name or shop group: "Bike covers" → "bike", anything else → "car". */
export const vehicleWord = (text: string): "bike" | "car" => (/\b(bike|scooter|scooty|two[\s-]*wheeler|motorcycle)s?\b/i.test(text) ? "bike" : "car");

/**
 * A listing family's shop card (one per family and colour, src/lib/server/catalog.ts) links to its
 * first member. Where the shopper has chosen a car (its accessories page, or the shop with "Fits my
 * car"), the card should open and price that car's own product instead: this swaps them in.
 * Client-safe.
 */
export function forCar<T extends { slug: string; href: string; price: number | null; mrp: number | null; tier: unknown; priceFrom: boolean; image: unknown; buyable: boolean; availability: string; family?: { byCar?: Record<string, FamilyMember> } }>(
  item: T,
  modelSlug: string | null | undefined,
): T {
  const m = modelSlug ? item.family?.byCar?.[modelSlug] : undefined;
  if (!m) return item;
  return {
    ...item,
    slug: m.slug,
    href: m.href,
    price: m.price,
    mrp: m.mrp !== null && m.price !== null && m.mrp > m.price ? m.mrp : null,
    priceFrom: false,
    tier: tierFor(m.price),
    image: m.image.kind === "none" ? item.image : m.image,
    buyable: m.buyable,
    availability: m.availability,
  };
}
