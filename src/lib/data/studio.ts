/**
 * WORKSHOP SERVICES (PPF, audio installation, interiors, body kits, off-road builds, tuning, "Build your car")
 *
 * These pages sell work done on the customer's car in a workshop. Riderzpro doesn't offer that now, so they
 * are off: each address answers with a temporary redirect to the closest shelf of the shop (src/proxy.ts),
 * and nothing links to them (menus, home, search, sitemap, texts). Nothing is deleted: set
 * NEXT_PUBLIC_STUDIO_SERVICES_LIVE=true on the server and rebuild to have them all back.
 *
 * Not part of this: products of the same kind (lift kits, spoilers…), and installation as a choice on a
 * product (src/lib/store/install.ts).
 */
export const STUDIO_SERVICES_LIVE = process.env.NEXT_PUBLIC_STUDIO_SERVICES_LIVE === "true";

/** Each page (with everything below it) and where it leads while it is off. src/proxy.ts lists them again in its matcher. */
export const STUDIO_PATHS: Record<string, string> = {
  "/ppf": "/shop/covers-guards",
  "/audio": "/shop/multimedia",
  "/interiors": "/shop/interior",
  "/body-kits": "/shop/exterior",
  "/off-road": "/shop/off-roading",
  "/performance": "/shop/accessories",
  "/build": "/shop",
  "/builds": "/shop",
  "/car-modification": "/shop",
  "/suv-modification": "/shop/off-roading",
};

/** Products that are workshop work with a price. Off the shop with the rest. */
const STUDIO_PRODUCTS = new Set(["stage-1-ecu-remap"]);

/** Kinds of "product" that are workshop work: no shelf label for them while it is off. */
export const STUDIO_WORK: ReadonlySet<string> = new Set(["ECU tuning"]);

/** Where a link to a workshop page leads while those pages are off; null for every other link. */
export function studioRedirect(href: string): string | null {
  if (STUDIO_SERVICES_LIVE) return null;
  const path = href.replace(/^https?:\/\/[^/]+/, "").replace(/[?#].*$/, "");
  return STUDIO_PATHS[`/${path.split("/")[1]?.toLowerCase()}`] ?? null;
}

export const studioHidden = (href: string): boolean => studioRedirect(href) !== null;

export const studioProduct = (slug: string): boolean => !STUDIO_SERVICES_LIVE && STUDIO_PRODUCTS.has(slug);

/** Drops links to workshop pages from a list while they are off. */
export const withoutHiddenStudio = <T extends { href: string }>(links: T[]): T[] => links.filter((l) => !studioHidden(l.href));
