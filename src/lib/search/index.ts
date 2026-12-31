import { studioHidden } from "@/lib/data/studio";
import "server-only";

import { DEPARTMENTS, departmentHref } from "@/lib/data/taxonomy";
import { AUDIO_PACKAGES, DETAIL_SERVICES, FACELIFT_CONVERSIONS } from "@/lib/data/services";
import { liveBuilds } from "@/lib/server/builds";
import { LANDING_MODELS, findModelBySlug } from "@/lib/data/vehicles";
import { BRANDS, type CatalogItem } from "@/lib/catalog";
import type { ShopItem } from "@/lib/catalog/types";
import { suggestionsFor } from "@/lib/catalog/car-search";
import { products } from "@/lib/catalog/family";
import { catalogSnapshot, countWhere } from "@/lib/server/catalog";
import { liveVendorItems } from "@/lib/server/marketplace";
import { COLLECTIONS } from "@/lib/data/collections";
import { rupees } from "@/lib/format";
import { productHref } from "@/lib/store/types";
import { norm, type SearchBrand, type SearchEntry, type SearchIndex } from "./match";

export * from "./match";

/** Detail-service ids rendered as anchors on /ppf ("Goes with it" cards: the first four non-film services). */
const PPF_PAGE_ANCHORS = new Set(
  DETAIL_SERVICES.filter((s) => s.slug !== "paint-protection-film")
    .slice(0, 4)
    .map((s) => s.slug),
);

/** One search entry per listed product, from the database. RECOIL is SKU-first ("SPL4200" finds SPL4200.4). */
/** What the matching needs to know of a product besides its words. */
const facts = (i: ShopItem) => ({ buyable: i.buyable, ...(i.code ? { code: i.code } : {}), ...(i.fitment.includes("universal") ? { fitsAll: true } : {}) });

function productEntry(i: CatalogItem): SearchEntry {
  const price = i.availability === "coming-soon" ? "Coming soon" : i.price !== null ? `${i.priceFrom ? "From " : ""}${rupees(i.price)}` : "Price on request";
  if (i.brand === "recoil") {
    return { id: `recoil-${i.slug}`, kind: "RECOIL", title: i.code ? `${i.code} — ${i.title}` : i.title, meta: `${price} · ${i.sub}`, href: productHref(i.slug), keywords: norm(`recoil ${i.code ?? ""} ${i.keywords} car audio`), buyable: i.buyable };
  }
  if (i.id.startsWith("autoform:design-")) {
    return { id: `autoform-${i.slug}`, kind: "Autoform", title: i.title, meta: `${price} · ${i.sub}`, href: productHref(i.slug), keywords: norm(`autoform ${i.code ?? ""} ${i.keywords} seat cover seat covers interior`), buyable: i.buyable };
  }
  // Expand fitment slugs into brand + model names so "BMW ambient lighting" finds a part listed only against the 3 Series and GLC.
  const fitment = i.fitment
    .map((slug) => {
      const model = findModelBySlug(slug);
      return model ? `${model.brand} ${model.name}` : slug;
    })
    .join(" ");
  return { id: `product-${i.slug}`, kind: "Product", title: i.title, meta: `${price} · ${i.sub}`, href: productHref(i.slug), keywords: norm(`${i.keywords} ${i.brandName} ${fitment} accessories`), buyable: i.buyable };
}

/** The whole search index, built from the database (products) and the site's own pages. */
export async function buildSearchIndex(): Promise<SearchIndex> {
  const [snap, BUILDS, SELLER_ITEMS] = await Promise.all([catalogSnapshot(), liveBuilds(), liveVendorItems()]);
  const { items: CATALOG, families: FAMILIES } = snap;
  // A listing family (e.g. one car cover in 54 cars and 4 colours) has one shop card per colour; search
  // also gets one entry per car, so "swift car cover" opens the Swift cover. One colour per car is
  // enough: the product page switches colour.
  const FAMILY_CARS: SearchEntry[] = [];
  for (const members of FAMILIES.values()) {
    const seen = new Set<string>();
    for (const d of members) {
      const car = d.variant?.car;
      if (!car || seen.has(car)) continue;
      seen.add(car);
      const price = d.availability === "coming-soon" ? "Coming soon" : d.price !== null ? rupees(d.price) : "Price on request";
      FAMILY_CARS.push({
        id: `family-${d.slug}`,
        kind: "Product",
        title: d.variant?.colour ? d.title.replace(new RegExp(`\\s*[—-]\\s*${d.variant.colour.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "") : d.title,
        meta: `${price} · ${d.variant?.familyName ?? d.brandName}`,
        href: productHref(d.slug),
        keywords: norm(`${d.title} ${car} ${d.variant?.familyName ?? ""} ${d.code ?? ""} ${d.groupName} ${/\bcovers?\b/i.test(d.variant?.familyName ?? "") ? "cover covers" : ""}`),
        buyable: d.availability !== "coming-soon" && d.price !== null,
        ...(d.code ? { code: d.code } : {}),
      });
    }
  }
  // Only what a department holds today, so "bike cover" doesn't lead to one without any.
  const shelf = (d: (typeof DEPARTMENTS)[number]) => {
    const here = [...CATALOG, ...SELLER_ITEMS].filter((i) => i.category === d.slug);
    const groups = new Set(here.map((i) => i.group));
    return [...d.groups.filter((g) => groups.has(g.slug)).map((g) => g.name), ...new Set(here.map((i) => i.sub))].join(" ");
  };
  const SEARCH_INDEX: SearchEntry[] = [
  // Brands come first in construction order so an exact brand name — "recoil",
  // "autoform", "blaupunkt" — always has a destination, whether or not that
  // brand has products listed yet.
  ...BRANDS.map((b) => {
    const count = snap.each.filter((i) => i.brand === b.slug).length;
    return {
      id: `brand-${b.slug}`,
      kind: "Brand" as const,
      title: `${b.name} — all products`,
      meta: count > 0 ? `${b.position} · ${products(count)}` : "Catalogue not published yet",
      href: `/brands/${b.slug}`,
      keywords: norm(`${b.name} ${b.position} ${b.tagline} ${b.categories.join(" ")} brand shop by brand`),
    };
  }),
  ...CATALOG.map((i) => ({ ...productEntry(i), ...facts(i) })),
  ...FAMILY_CARS,
  // Admin-approved products of approved sellers only (liveVendorItems applies the same gate as the shop).
  ...SELLER_ITEMS.map((i) => ({
    id: `seller-${i.id}`,
    kind: "Product" as const,
    title: i.title,
    meta: `${i.price !== null ? rupees(i.price) : "Price on request"} · ${i.seller?.name ?? "Seller"}`,
    href: i.href,
    keywords: norm(`${i.keywords} ${i.title} ${i.seller?.name ?? ""} seller marketplace`),
    ...facts(i),
  })),
  // Help pages people look for by name.
  ...[
    { id: "faq", title: "FAQ — ordering, fitment, delivery, returns", href: "/faq", k: "faq help questions ordering fitment delivery returns payment" },
    { id: "track", title: "Track your order", href: "/track-order", k: "track order tracking where is my order delivery status" },
    { id: "shipping", title: "Shipping & delivery", href: "/support/shipping", k: "shipping delivery charges free shipping dispatch" },
    { id: "returns", title: "Returns & refunds", href: "/support/returns", k: "returns refund exchange cancel cancellation fitment guarantee" },
    { id: "wishlist", title: "Your wishlist", href: "/wishlist", k: "wishlist saved items favourites" },
  ].map((h) => ({
    id: `help-${h.id}`,
    kind: "Service" as const,
    title: h.title,
    meta: "Help",
    href: h.href,
    keywords: norm(h.k),
  })),
  ...DEPARTMENTS.map((d) => ({
    id: `cat-${d.slug}`,
    kind: "Category" as const,
    title: d.name,
    meta: d.tagline,
    href: departmentHref(d.slug),
    keywords: norm(`${d.name} ${shelf(d)} accessories shop department`),
  })),
  ...COLLECTIONS.map((c) => ({ c, count: countWhere(snap, c.match) }))
    .filter((x) => x.count > 0)
    .map(({ c, count }) => ({
      id: `collection-${c.slug}`,
      kind: "Category" as const,
      title: `${c.name} — collection`,
      meta: `${c.tagline} · ${products(count)}`,
      href: `/collections/${c.slug}`,
      keywords: norm(`${c.name} ${c.tagline} ${c.blurb} collection offers deals`),
    })),
  ...LANDING_MODELS.map((m) => ({
    id: `model-${m.brandSlug}-${m.slug}`,
    kind: "My Car" as const,
    title: `${m.name} accessories`,
    meta: `${m.brand} · ${m.body}`,
    href: `/accessories/${m.slug}`,
    keywords: norm(`${m.brand} ${m.name} ${m.body} accessories modification parts fitment`),
  })),
  ...AUDIO_PACKAGES.map((a) => ({
    id: `audio-${a.slug}`,
    kind: "Service" as const,
    title: `${a.name} audio package`,
    meta: `${rupees(a.price)} ${a.priceNote}`,
    href: `/audio#${a.slug}`,
    keywords: norm(`${a.name} audio speakers dsp amplifier subwoofer sound ${a.bestFor}`),
  })),
  ...DETAIL_SERVICES.map((d) => ({
    id: `ppf-${d.slug}`,
    kind: "Service" as const,
    title: d.name,
    // The PPF entry is priced per car on /ppf (from the quote helper), so no
    // "from" figure is shown here that could contradict it.
    meta: d.slug === "paint-protection-film" ? "Priced for your car" : `From ${rupees(d.price)}`,
    // Only the services /ppf lists as cards have an anchor; the rest go to the page.
    href: PPF_PAGE_ANCHORS.has(d.slug) ? `/ppf#${d.slug}` : d.slug === "paint-protection-film" ? "/ppf#packages" : "/ppf",
    keywords: norm(`${d.name} ppf paint protection ceramic detailing wrap ${d.category}`),
  })),
  ...FACELIFT_CONVERSIONS.map((f) => ({
    id: `facelift-${f.slug}`,
    kind: "Service" as const,
    title: `${f.to}`,
    meta: `${f.from} · from ${rupees(f.price)}`,
    href: `/body-kits#${f.slug}`,
    keywords: norm(`${f.from} ${f.to} facelift conversion body kit bumper headlamp`),
  })),
  ...BUILDS.map((b) => ({
    id: `build-${b.slug}`,
    kind: "Build" as const,
    title: b.title,
    meta: b.cost !== null ? `${b.vehicle} · ${rupees(b.cost)}` : b.vehicle,
    href: `/builds/${b.slug}`,
    keywords: norm(`${b.title} ${b.vehicle} ${b.tag} build modified`),
  })),
  ];

  /** Brand shortcuts for the search panel — name, destination and product count. */
  const SEARCH_BRANDS: SearchBrand[] = BRANDS.map((b) => ({
    slug: b.slug,
    name: b.name,
    href: `/brands/${b.slug}`,
    count: snap.each.filter((i) => i.brand === b.slug).length,
  }));

  return { entries: SEARCH_INDEX.filter((e) => !studioHidden(e.href)), brands: SEARCH_BRANDS, suggestions: suggestionsFor([...CATALOG, ...SELLER_ITEMS]) };
}
