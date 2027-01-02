import "server-only";

import type { AppImage, Category, Note, ProductCard, ProductDetail, ProductList, Review, Vehicle } from "@contract";
import { policyFacts } from "@/components/marketplace/storeFacts";
import { facetsFor, filterCatalog, filtersFromQuery, itemFits, SORTS, type CatalogQuery } from "@/lib/catalog/filters";
import { searchItems } from "@/lib/catalog/car-search";
import { bySize, forCar } from "@/lib/catalog/family";
import type { ShopItem } from "@/lib/catalog/types";
import { SITE } from "@/lib/data/site";
import { DEPARTMENTS, DEPARTMENT_BY_SLUG } from "@/lib/data/taxonomy";
import { BRANDS, findModelBySlug } from "@/lib/data/vehicles";
import { catalogSnapshot, familyOf, relatedProducts, type CatalogSnapshot } from "@/lib/server/catalog";
import { ApiError } from "@/lib/server/http";
import { liveVendorItems, liveVendorProduct } from "@/lib/server/marketplace";
import { productReviews } from "@/lib/server/reviews";
import { DISPATCH_PROMISE } from "@/lib/store/shipping";
import { installMode } from "@/lib/store/install";
import { productHref, type ProductDetail as HouseDetail } from "@/lib/store/types";
import { fileHref, vendorLineSlug, vendorProductHref } from "@/lib/vendor/types";
import { appImage, mediaImage } from "./image";

/**
 * Products for the buyer app: the website's own items, filters, sorting and prices (src/lib/catalog,
 * src/lib/server/catalog.ts, marketplace.ts), put into the app's shapes (shared/app-contract).
 * Nothing about price, stock or "Coming soon" is decided here.
 */

export const PAGE_SIZE = 24;
/** Stock is mentioned only when this few are left (as on the website). */
const LOW_STOCK = 5;

/** Everything on sale or shown: Riderzpro's range first, then approved sellers' products. */
export async function allItems(): Promise<{ items: ShopItem[]; snap: CatalogSnapshot }> {
  const [snap, sellers] = await Promise.all([catalogSnapshot(), liveVendorItems()]);
  return { items: [...snap.items, ...sellers], snap };
}

/** A vehicle model slug the app sent, or null. An unknown one is ignored: the list grows with the website. */
export const knownCar = (slug: string | null | undefined): string | null => (slug && findModelBySlug(slug) ? slug : null);

const noteFor = (p: { buyable: boolean; availability: string }): Note =>
  p.buyable ? null : p.availability === "coming-soon" ? "Coming soon" : p.availability === "out-of-stock" ? "Out of stock" : "Price on request";

const real = (mrp: number | null, price: number | null) => (mrp !== null && price !== null && mrp > price ? mrp : null);

export function toCard(listed: ShopItem, car: string | null, snap: CatalogSnapshot): ProductCard {
  const item = forCar(listed, car);
  const swapped = item !== listed;
  const buyable = item.buyable && item.price !== null;
  // As on the website's cards: a Riderzpro product that can't be bought shows no price; a seller's does.
  const price = item.price !== null && (buyable || item.seller) ? item.price : null;
  const seller = item.seller ? { slug: item.seller.slug, name: item.seller.name } : null;
  // A listing's card stands for several cars or sizes, so it can't be added as it is. Once the car is
  // known, a Riderzpro listing is down to one product; a seller's may still come in sizes.
  const hasOptions = seller ? item.hasOptions : (snap.details.get(item.slug)?.options.length ?? 0) > 0 || (item.hasOptions && !swapped);
  return {
    slug: item.slug,
    seller,
    lineId: seller ? vendorLineSlug(item.slug) : item.slug,
    title: item.title,
    brand: item.brandName,
    price,
    mrp: real(item.mrp, price),
    from: price !== null && item.priceFrom,
    image: appImage(item.image, item.title),
    buyable,
    note: noteFor({ buyable, availability: item.availability }),
    hasOptions,
    fits: car !== null && itemFits(listed, car),
    rating: item.rating !== null && item.reviews ? { average: item.rating, count: item.reviews } : null,
  };
}

/* ------------------------------------------------------------------ lists */

/**
 * One page of the shop. The query takes the website's own filter names (brand, category, group, min, max,
 * stock, fits, q, sort …) plus `car` (whose price and photo a listing shows) and `cursor`.
 */
export async function listProducts(params: URLSearchParams): Promise<ProductList> {
  const query: CatalogQuery = Object.fromEntries(params);
  const filters = filtersFromQuery(query);
  if (filters.fits) filters.fits = knownCar(filters.fits);
  const cursor = params.get("cursor") ?? "0";
  if (!/^\d{1,6}$/.test(cursor)) throw new ApiError(400, "invalid", "That page doesn't exist.");
  const start = Number(cursor);

  const { items, snap } = await allItems();
  // The search comes first and keeps its own order; the website's filters and counts then apply to what it found.
  const { items: pool, car: named } = searchItems(items, filters.q);
  const searching = filters.q.trim() !== "";
  filters.q = "";
  const kept = new Set(filterCatalog(pool, filters));
  const found = searching && filters.sort === "popular" ? pool.filter((i) => kept.has(i)) : [...kept];
  // A car named in the search is the one its results are shown and priced for.
  const shownFor = named ?? knownCar(params.get("car")) ?? filters.fits;

  let facets: ProductList["facets"] = null;
  if (start === 0) {
    // The app lists and counts cards, so a card is one here whatever is behind it.
    const f = facetsFor(pool.map((i) => (i.family ? { ...i, family: { ...i.family, members: 1 } } : i)), filters);
    facets = { categories: f.categories, groups: f.groups, brands: f.brands, availability: f.availability };
  }
  return {
    products: found.slice(start, start + PAGE_SIZE).map((i) => toCard(i, shownFor, snap)),
    total: found.length,
    next: start + PAGE_SIZE < found.length ? String(start + PAGE_SIZE) : null,
    facets,
    sorts: SORTS,
    car: shownFor ? { slug: shownFor, name: findModelBySlug(shownFor)?.name ?? shownFor } : null,
  };
}

/** Departments and groups that have something in them, with how many. */
export function categoriesOf(items: ShopItem[]): Category[] {
  const counts = new Map<string, number>();
  for (const i of items) {
    counts.set(i.category, (counts.get(i.category) ?? 0) + 1);
    counts.set(`${i.category}/${i.group}`, (counts.get(`${i.category}/${i.group}`) ?? 0) + 1);
  }
  return DEPARTMENTS.filter((d) => counts.has(d.slug)).map((d) => ({
    slug: d.slug,
    name: d.name,
    tagline: d.tagline,
    image: mediaImage(d.image),
    count: counts.get(d.slug)!,
    groups: d.groups.flatMap((g) => {
      const count = counts.get(`${d.slug}/${g.slug}`);
      return count ? [{ slug: g.slug, name: g.name, count }] : [];
    }),
  }));
}

export const vehicles = (): Vehicle[] =>
  BRANDS.flatMap((b) => b.models.map((m) => ({ slug: m.slug, make: b.name, makeSlug: b.slug, name: m.name, years: m.years, variants: m.variants })));

/* ---------------------------------------------------------------- product */

function fitment(slugs: string[], car: string | null): ProductDetail["fitment"] {
  const universal = slugs.includes("universal");
  const cars = slugs.flatMap((s) => {
    const m = s === "universal" ? undefined : findModelBySlug(s);
    return m ? [`${m.brand} ${m.name}`] : [];
  });
  const answer = car === null ? null : slugs.length === 0 ? "unknown" : universal || slugs.includes(car) ? "yes" : "no";
  return { universal, cars, answer };
}

/** Whether at least one choice of every option can be bought: the rules of checkBuyable (src/lib/shopify/variants.ts). */
const canBuy = (d: HouseDetail): boolean =>
  d.price !== null &&
  d.indexable &&
  d.availability !== "coming-soon" &&
  d.availability !== "out-of-stock" &&
  d.options.every((o) => o.values.some((v) => v.available));

const images = (list: HouseDetail["images"], title: string): AppImage[] => list.flatMap((i) => appImage(i, title) ?? []);

export async function houseProduct(slug: string, car: string | null): Promise<ProductDetail> {
  const { items, snap } = await allItems();
  const d = snap.details.get(slug);
  if (!d) throw new ApiError(404, "not_found", "This product is no longer available.");
  const [members, reviews, related] = await Promise.all([familyOf(slug), productReviews(slug, 10), relatedProducts(slug, 10)]);
  const buyable = canBuy(d);
  const price = buyable ? d.price : null;
  const photos = images(d.images, d.title);
  const fits = fitment(d.fitment, car);
  return {
    slug,
    seller: null,
    lineId: slug,
    title: d.title,
    brand: d.brandName,
    price,
    mrp: real(d.mrp, price),
    from: buyable && d.priceFrom,
    image: photos[0] ?? null,
    images: photos,
    buyable,
    note: noteFor({ buyable, availability: d.availability }),
    hasOptions: d.options.length > 0,
    fits: fits.answer === "yes",
    rating: d.rating !== null && d.reviews ? { average: d.rating, count: d.reviews } : null,
    code: d.code,
    category: { slug: d.department, name: DEPARTMENT_BY_SLUG[d.department].name },
    group: { slug: d.group, name: d.groupName },
    left: buyable && d.stock !== null && d.stock <= LOW_STOCK ? d.stock : null,
    options: d.options.map((o) => ({
      id: o.id,
      name: o.name,
      values: o.values.map((v) => ({ id: v.id, label: v.label, priceDelta: v.priceDelta, mrpDelta: v.mrpDelta ?? 0, available: v.available })),
    })),
    variants:
      members.length < 2
        ? []
        : members.map((m) => {
            const ok = canBuy(m);
            const p = ok ? m.price : null;
            const sized = bySize(m.variant?.familyName ?? "");
            return { slug: m.slug, seller: null, colour: m.variant?.colour ?? null, size: sized ? (m.variant?.car ?? null) : null, car: sized ? null : (m.variant?.car ?? null), price: p, mrp: real(m.mrp, p), buyable: ok, current: m.slug === slug };
          }),
    summary: d.summary,
    highlights: d.highlights,
    specs: d.specs,
    fitment: fits,
    warranty: d.warranty && d.warranty !== "—" ? d.warranty : null,
    delivery: d.delivery ?? (buyable ? `${DISPATCH_PROMISE} of your order` : null),
    returns: null,
    installation: d.installation ? { price: d.installation.price } : null,
    installChoice: installMode(d),
    reviews: reviews.map(toReview),
    similar: related.map((i) => toCard(items.find((x) => x.slug === i.slug && !x.seller) ?? i, car, snap)),
    shareUrl: `${SITE.url}${productHref(slug)}`,
  };
}

export async function sellerProduct(sellerSlug: string, slug: string, car: string | null): Promise<ProductDetail> {
  const page = await liveVendorProduct(sellerSlug, slug);
  if (!page) throw new ApiError(404, "not_found", "This product is no longer available.");
  const { product: p, seller: s, options } = page;
  const seller = { slug: s.slug, name: s.name };
  const { items, snap } = await allItems();
  const buyable = p.stock > 0 && !p.comingSoon;
  const photos = images(p.images.map((id) => ({ kind: "remote" as const, src: fileHref(id), alt: p.title, fit: "contain" as const, tone: "light" as const })), p.title);
  const fits = fitment(p.fitment, car);
  const similar = items.filter((i) => i.category === p.department && i.group === p.groupSlug && i.buyable && !(i.seller && i.slug === p.slug));
  const [delivery, returns] = [policyFacts({ ...s, acceptsReturns: null }), policyFacts({ ...s, handlingDays: null, shipsTo: null })];
  return {
    slug: p.slug,
    seller,
    lineId: vendorLineSlug(p.slug),
    title: p.title,
    brand: p.brand,
    price: p.price,
    mrp: real(p.mrp, p.price),
    from: false,
    image: photos[0] ?? null,
    images: photos,
    buyable,
    note: noteFor({ buyable, availability: p.comingSoon ? "coming-soon" : "out-of-stock" }),
    hasOptions: false,
    fits: fits.answer === "yes",
    rating: null,
    code: p.sku,
    category: { slug: p.department, name: DEPARTMENT_BY_SLUG[p.department].name },
    group: { slug: p.groupSlug, name: p.groupName },
    left: buyable && p.stock <= LOW_STOCK ? p.stock : null,
    options: [],
    variants:
      options.length < 2
        ? []
        : options.map((o) => ({ slug: o.slug, seller, colour: o.colour, size: o.size, car: o.carName, price: o.price, mrp: real(o.mrp, o.price), buyable: o.buyable, current: o.slug === p.slug })),
    summary: p.summary,
    highlights: p.highlights,
    specs: p.specs,
    fitment: fits,
    warranty: p.warrantyMonths ? `${p.warrantyMonths} month${p.warrantyMonths === 1 ? "" : "s"}` : null,
    delivery: delivery.join(" · ") || null,
    returns: returns[0] ?? null,
    installation: null,
    reviews: [],
    similar: similar.slice(0, 10).map((i) => toCard(i, car, snap)),
    shareUrl: `${SITE.url}${vendorProductHref(s.slug, p.slug)}`,
  };
}

function toReview(r: Awaited<ReturnType<typeof productReviews>>[number]): Review {
  return { id: r.id, name: r.name, city: r.city, vehicle: r.vehicle, rating: r.rating, title: r.title, body: r.body, date: r.date };
}
