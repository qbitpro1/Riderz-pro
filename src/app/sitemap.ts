import { studioHidden } from "@/lib/data/studio";
import type { MetadataRoute } from "next";
import { SITE } from "@/lib/data/site";
import { CATEGORIES } from "@/lib/data/products";
import { liveBuilds } from "@/lib/server/builds";
import { LANDING_MODELS } from "@/lib/data/vehicles";
import { SEO_LANDINGS } from "@/lib/data/seo";
import { LEGAL_POLICIES, SUPPORT_POLICIES } from "@/lib/data/policies";
import { productHref, type ProductDetail } from "@/lib/store/types";
import { PPF_LANDINGS } from "@/lib/ppf/landings";
import { PPF_FILMS } from "@/lib/ppf/films";
import { GUIDE as PPF_GUIDE } from "@/lib/ppf/guide";
import { CATEGORIES as RECOIL_CATEGORIES } from "@/lib/data/recoil";
import { BRANDS } from "@/lib/catalog/brands";
import { catalogSnapshot } from "@/lib/server/catalog";
import { COLLECTIONS } from "@/lib/data/collections";
import { marketplaceUrls } from "@/lib/server/marketplace";
import { listingItems } from "@/lib/server/listing";
import { leadSlug } from "@/lib/catalog/family";
import { SHELVES, shelfHref } from "@/lib/data/shelves";
import { ARTICLES, articleHref, isoDate } from "@/lib/blog";

// Made when it is asked for: a sitemap made with the build misses products added since the last release.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Approved storefronts and live seller products; empty (never an error) when there is no database.
  const market = await marketplaceUrls();
  // Products from the database; without one the sitemap still lists every other page.
  const snap = await catalogSnapshot().catch(() => null);
  const CATALOG = snap?.items ?? [];
  const PRODUCT_DETAILS = snap ? [...snap.details.values()] : [];
  const BUILDS = await liveBuilds();
  // Of a cover's colours only the page that stands for the model, the one the others name as canonical.
  const leads = (d: ProductDetail) => !d.variant || leadSlug(snap?.families.get(d.variant.family) ?? [], d) === d.slug;
  const shelves = (await Promise.all(SHELVES.map(async (s) => ({ s, n: (await listingItems(`shelf:${s.department}/${s.slug}`).catch(() => null))?.length ?? 0 })))).filter((x) => x.n > 0);
  const blogDate = ARTICLES.map((a) => a.updated ?? a.date).sort().at(-1)!;
  const url = (path: string) => `${SITE.url}${path}`;

  const entry = (
    path: string,
    priority: number,
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] = "weekly",
    // Only where it is known: a date that is always today tells a search engine nothing.
    lastModified?: Date,
  ) => ({ url: url(path), ...(lastModified ? { lastModified } : {}), changeFrequency, priority });

  const all = [
    entry("/", 1),
    entry("/autoform", 0.85),
    entry("/ppf/quote", 0.85),
    entry("/ppf/films", 0.8),
    entry("/ppf/guide", 0.75),
    entry("/vendor", 0.6, "monthly"),
    entry("/offline-store", 0.5, "monthly"),
    entry("/shop", 0.9),
    entry("/collections", 0.8),
    entry("/build", 0.9),
    entry("/audio", 0.8),
    entry("/ppf", 0.8),
    entry("/off-road", 0.8),
    entry("/body-kits", 0.8),
    entry("/interiors", 0.8),
    entry("/performance", 0.8),
    entry("/garage", 0.8),
    entry("/builds", 0.7),
    entry("/contact", 0.6, "monthly"),
    entry("/why-riderzpro", 0.6, "monthly"),

    entry("/recoil", 0.85),
    entry("/brands", 0.85),
    entry("/build-audio", 0.75),

    ...BRANDS.map((b) => entry(`/brands/${b.slug}`, 0.75)),
    ...COLLECTIONS.filter((c) => CATALOG.some(c.match)).map((c) => entry(`/collections/${c.slug}`, 0.75)),

    ...SEO_LANDINGS.map((l) => entry(`/${l.slug}`, 0.75)),
    ...PPF_LANDINGS.map((l) => entry(`/ppf/${l.slug}`, 0.75)),
    ...PPF_FILMS.map((f) => entry(`/ppf/films/${f.slug}`, 0.6)),
    ...PPF_GUIDE.map((a) => entry(`/ppf/guide/${a.slug}`, 0.6)),
    ...RECOIL_CATEGORIES.map((c) => entry(`/recoil/${c.slug}`, 0.7)),
    // Every indexable product once, at its unified URL. Held-back products
    // (coming-soon, unpriced) are not indexable and stay out.
    ...PRODUCT_DETAILS.filter((d) => d.indexable && leads(d)).map((d) => entry(productHref(d.slug), 0.65, "weekly", snap?.updated.get(d.slug))),
    ...shelves.map(({ s }) => entry(shelfHref(s), 0.85)),
    entry("/blog", 0.7, "weekly", new Date(isoDate(blogDate))),
    ...ARTICLES.map((a) => entry(articleHref(a.slug), 0.7, "monthly", new Date(isoDate(a.updated ?? a.date)))),
    ...CATEGORIES.map((c) => entry(`/shop/${c.slug}`, 0.8)),
    ...LANDING_MODELS.map((m) => entry(`/accessories/${m.slug}`, 0.8)),
    ...BUILDS.map((b) => entry(`/builds/${b.slug}`, 0.6)),
    ...market.map((m) => entry(m.path, m.path.split("/").length > 3 ? 0.6 : 0.7, "weekly", m.lastModified ?? undefined)),
    entry("/faq", 0.5, "monthly"),
    entry("/track-order", 0.3, "yearly"),
    entry("/warranty", 0.4, "monthly"),
    entry("/offers", 0.5, "daily"),
    entry("/assistant", 0.5, "monthly"),
    ...SUPPORT_POLICIES.map((p) => entry(`/support/${p.slug}`, 0.4, "monthly")),
    ...LEGAL_POLICIES.map((p) => entry(`/legal/${p.slug}`, 0.3, "yearly")),
  ];
  return all.filter((e) => !studioHidden(e.url));
}
