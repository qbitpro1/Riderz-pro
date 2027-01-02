import { tierFor, type FamilyMember } from "./types";

/** What a listing's models are, going by its name or shop group: "Bike covers" → "bike", anything else → "car". */
export const vehicleWord = (text: string): "bike" | "car" => (/\b(bike|scooter|scooty|two[\s-]*wheeler|motorcycle)s?\b/i.test(text) ? "bike" : "car");

/**
 * True for listings whose models are sizes, not cars: bulbs (the fitting, "H4/H19") and wiper blades (the length).
 * The size is kept in `variant.car`, so these pick, group and price the same way a car's own product does.
 */
export const bySize = (text: string): boolean => /\b(bulb|wiper)s?\b/i.test(text);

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

/**
 * How many products these cards stand for: mud flaps made for 184 cars are one card and 184 products. Every number of
 * products on the site is counted this way. For one car (`oneCar`) each card opens that car's own product, so it counts once.
 */
export const productCount = (cards: { family?: { members?: number } }[], oneCar = false): number =>
  oneCar ? cards.length : cards.reduce((n, c) => n + (c.family?.members ?? 1), 0);

/** "1 product", "1,046 products". */
export const products = (n: number): string => `${n.toLocaleString("en-IN")} ${n === 1 ? "product" : "products"}`;

type Member = { slug: string; indexable: boolean; variant?: { car: string | null; colour?: string | null } | null };

/** The other colours of a listing family for the same car or bike, itself included, in catalogue order. */
export const sameCar = <T extends Member>(members: T[], of: Member): T[] => members.filter((m) => (m.variant?.car ?? null) === (of.variant?.car ?? null));

/**
 * The one page search engines are asked to show for a car: one cover in four colours is one product to
 * somebody searching "Creta car cover", and four nearly equal pages would compete with each other. It is the silver
 * one, the plain cover most models have, else the first in catalogue order. (Not the cheapest or the one in stock:
 * those change, and this address should not.) The other colours stay open to shoppers and name this one as their canonical page.
 */
export function leadSlug(members: Member[], of: Member): string {
  if (!of.variant || !of.indexable) return of.slug;
  const open = sameCar(members, of).filter((m) => m.indexable);
  return (open.find((m) => m.variant?.colour === "Silver") ?? open[0])?.slug ?? of.slug;
}

/** A family's product for one car (or size) without its colour: "Riderzpro Car Body Cover for Hyundai Creta". */
export const modelTitle = (v: { familyName: string; car: string | null }): string => (v.car ? `${v.familyName}${bySize(v.familyName) ? ", " : " for "}${v.car}` : v.familyName);
