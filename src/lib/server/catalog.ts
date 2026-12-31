import "server-only";

import { z } from "@/lib/zod";
import { sql, sqlSlow, type Query } from "@/lib/db/client";
import { productHref } from "@/lib/store/types";
import { BRANDS, LIVE_BRANDS, itemFits, tierFor, type BrandSlug, type CatalogItem } from "@/lib/catalog";
import { withBestsellers } from "@/lib/catalog/bestsellers";
import { forCar, leadSlug, modelTitle, vehicleWord } from "@/lib/catalog/family";
import type { FamilyMember, ShopItem } from "@/lib/catalog/types";
import { MEDIA } from "@/lib/media";
import { CATEGORIES } from "@/lib/data/products";
import { studioProduct } from "@/lib/data/studio";
import type { ProductDetail, ProductVariant } from "@/lib/store/types";
import { gstRegistered } from "@/lib/invoice/supplier";
import { offeredInstallation } from "@/lib/store/install";
import { ApiError } from "./http";
import { audit } from "./vendors";

/**
 * THE PRODUCT CATALOGUE (database)
 *
 * Every product the site sells (Riderzpro's own range, RECOIL, Autoform, Blaupunkt) is a row in
 * catalog_products. Pages, search, checkout, invoices and the assistant all read it through this
 * module. The brand price lists in the repo are only the import source: any product in them that
 * is not in the database yet is added (on start-up and on the first read); rows already there are
 * never overwritten, so the admin's price, MRP, stock and live/hidden choices stay.
 *
 * Reads go through a snapshot held in memory (the catalogue is read on almost every page). It is
 * rebuilt when the database says something changed (checked at most once a second), so an edit
 * shows everywhere, on every server, within a second.
 *
 *   stock NULL  not counted: made to order, or the supplier's stock (the price list's availability)
 *   stock n     units on hand: orders take them, cancellations put them back; 0 shows "Out of stock"
 *   hidden      off the shop, search and product pages, and can't be ordered
 */

type Row = {
  slug: string;
  item_id: string | null;
  brand: string;
  status: "live" | "hidden";
  item: CatalogItem | null;
  detail: ProductDetail;
  price: number | null;
  mrp: number | null;
  stock: number | null;
  sort: number;
  /** "on": it sells as soon as it has a price. "off": the seller shows it as Coming soon. */
  sale: "on" | "off";
  updated_at: Date;
  updated_by: string | null;
};

export type CatalogSnapshot = {
  /** Live products that are listed in the shop, in catalogue order. */
  items: CatalogItem[];
  byBrand: Record<BrandSlug, CatalogItem[]>;
  /** Every product by itself, where `items` has one card for a product made for many cars. For counting. */
  each: CatalogItem[];
  /** Product pages: every live product, listed or not (a held-back RECOIL row keeps a page). */
  details: Map<string, ProductDetail>;
  totals: { products: number; brands: number; categories: number; subcategories: number };
  /** Listing families (`ProductDetail.variant`): every live member, in catalogue order. */
  families: Map<string, ProductDetail[]>;
  /** When each live product last changed (the sitemap). */
  updated: Map<string, Date>;
};

/** How often (at most) the snapshot asks the database whether anything changed. */
const CHECK_MS = 1_000;

// Next.js can load this module more than once in one server (pages and API routes are bundled apart),
// so the snapshot lives on globalThis. Other processes and server instances notice a change through
// the version stamp (the latest product or review change), checked at most once a second.
type Cached = { version: string; checkedAt: number; snap: Promise<CatalogSnapshot> };
type Shared = {
  cached: Cached | null;
  importedOnce: boolean;
  /** The check now under way: everyone who asks meanwhile waits for this one. */
  checking?: Promise<CatalogSnapshot> | null;
  /** Counts the changes made in this process, so a check that began before one isn't kept. */
  changes?: number;
};
const shared: Shared = ((globalThis as { __riderzproCatalog?: Shared }).__riderzproCatalog ??= { cached: null, importedOnce: false });

/** Changes whenever a product row or a review decision changes. */
async function catalogVersion(): Promise<string> {
  const r = await sql<{ v: string }>(
    `SELECT concat((SELECT max(updated_at) FROM catalog_products), '|', (SELECT count(*) FROM catalog_products), '|',
                   (SELECT max(decided_at) FROM reviews)) AS v`,
  );
  return r[0]?.v ?? "";
}

/** Forget the snapshot (after any change to catalog_products or reviews). */
export function invalidateCatalog() {
  shared.cached = null;
  shared.checking = null;
  shared.changes = (shared.changes ?? 0) + 1;
}

/* ------------------------------------------------------------- import */

let importing: Promise<number> | null = null;

/** Adds every product from the price lists that isn't in the database yet. Returns how many. */
export function importCatalogFromFiles(): Promise<number> {
  importing ??= (async () => {
    // Loaded only here: the price lists are the import source, not something pages read.
    const { fileProducts } = await import("@/lib/store/file-source");
    const all = fileProducts();
    const have = new Set((await sql<{ slug: string }>("SELECT slug FROM catalog_products")).map((r) => r.slug));
    const fresh = all
      .map((p, sort) => ({ ...p, sort }))
      .filter((p) => !have.has(p.detail.slug))
      .map(({ detail, item, sort }) => ({
        slug: detail.slug,
        item_id: item?.id ?? null,
        brand: detail.brand,
        item,
        detail,
        price: detail.price,
        mrp: detail.mrp,
        // A positive count in the source starts the count; anything else is not counted.
        stock: detail.stock !== null && detail.stock > 0 ? detail.stock : null,
        sort,
      }));
    if (fresh.length === 0) return 0;
    await sqlSlow(
      `INSERT INTO catalog_products (slug, item_id, brand, item, detail, price, mrp, stock, sort, vendor_id)
       SELECT slug, item_id, brand, item, detail, price, mrp, stock, sort, (SELECT id FROM vendors WHERE house)
         FROM jsonb_to_recordset($1::jsonb)
           AS x(slug text, item_id text, brand text, item jsonb, detail jsonb, price int, mrp int, stock int, sort int)
       ON CONFLICT DO NOTHING`,
      // Some price-list text carries stray NUL characters, which Postgres JSON refuses; they are dropped.
      [JSON.stringify(fresh, (_k, v: unknown) => (typeof v === "string" ? v.replace(/\u0000/g, "") : v))],
    );
    console.info(`[catalog] imported ${fresh.length} product(s) from the price lists`);
    invalidateCatalog();
    return fresh.length;
  })().finally(() => {
    importing = null;
  });
  return importing;
}


/* ------------------------------------------------------------- reading */

/** A shop card for a product that has only a page. */
function cardFrom(r: Row): CatalogItem {
  const d = r.detail;
  const photo = d.images[0];
  return {
    id: `${r.brand}:${r.slug}`, brand: r.brand as BrandSlug, brandName: d.brandName, slug: r.slug, href: productHref(r.slug), hasOptions: d.options.length > 0,
    title: d.title, code: d.code, category: d.department, group: d.group, oe: d.oe, sub: d.groupName, price: r.price, mrp: r.mrp, priceFrom: d.priceFrom, tier: tierFor(r.price),
    image: !photo ? { kind: "none" } : photo.kind === "media" ? { kind: "media", key: photo.key, alt: photo.alt } : { ...photo },
    rating: null, reviews: null, fitment: d.fitment, availability: d.availability, buyable: false, installation: d.installation !== null, bestseller: false, badges: [],
    keywords: [d.title, d.code, d.brandName, d.groupName].filter(Boolean).join(" ").toLowerCase(),
  };
}

/** A maker's price list says "incl. 18% GST" of an extra charge. Not said while Riderzpro isn't registered (supplier.ts). */
function withoutGst(d: ProductDetail): ProductDetail {
  const clean = (s: string) => s.replace(/,?\s*\(?\b(?:incl\.?|including|inclusive of)\s*(?:18%\s*)?GST\)?/gi, "").trim();
  if (!d.specs.some((s) => /\bGST\b/i.test(s.value))) return d;
  return { ...d, specs: d.specs.map((s) => ({ ...s, value: clean(s.value) })) };
}

/** The database row with the admin's price, MRP and stock and the real review ratings laid over the imported record. */
function present(r: Row, rating: { rating: number; count: number } | undefined): { item: CatalogItem | null; detail: ProductDetail } {
  // A stock count of 0 always shows "Out of stock", even on a product marked Coming soon.
  const soldOut = r.stock === 0;
  const open = r.sale === "on" && r.price !== null;
  const held = !soldOut && r.sale === "off";
  const comingSoon = held || (!open && r.detail.availability === "coming-soon");
  // "Sell this now" also opens a page that was kept back while its price list entry was unconfirmed.
  const indexable = open || r.detail.indexable;
  const availability = held
    ? "coming-soon"
    : soldOut
      ? "out-of-stock"
      : r.detail.availability === "out-of-stock" || (open && r.detail.availability === "coming-soon")
        ? "in-stock"
        : r.detail.availability;
  const stars = rating ? Math.round(rating.rating * 10) / 10 : null;
  const seen = new Set<string>();
  const images = r.detail.images.filter((i) => {
    // Two stock picture names may be one picture (RETIRED in lib/media).
    const src = i.kind === "media" ? MEDIA[i.key]?.src : i.src;
    return src !== undefined && !seen.has(src) && Boolean(seen.add(src));
  });
  const installation = offeredInstallation(r.detail);
  const detail: ProductDetail = {
    ...(gstRegistered() ? r.detail : withoutGst(r.detail)),
    images,
    installation,
    price: r.price,
    mrp: r.mrp,
    stock: r.stock,
    availability,
    indexable,
    rating: stars,
    reviews: rating?.count ?? null,
  };
  // Kept off the shop's lists until its seller sells it: then it gets a card made from its page.
  const base = r.item ?? (open ? cardFrom(r) : null);
  if (!base) return { item: null, detail };
  const item: CatalogItem = {
    ...base,
    price: r.price,
    mrp: r.mrp,
    tier: r.price === base.price ? base.tier : tierFor(r.price),
    availability,
    buyable: r.price !== null && !comingSoon && !soldOut && indexable,
    installation: installation !== null,
    rating: stars,
    reviews: rating?.count ?? null,
    badges: held
      ? [...base.badges.filter((b) => b !== "Made to order" && b !== "Bestseller"), "Coming soon"]
      : soldOut
        ? [...base.badges.filter((b) => b !== "Made to order"), "Out of stock"]
        : open
          ? base.badges.filter((b) => b !== "Coming soon")
          : base.badges,
  };
  return { item, detail };
}

async function load(): Promise<CatalogSnapshot> {
  if (!shared.importedOnce) {
    await importCatalogFromFiles();
    shared.importedOnce = true;
  }
  const [rows, ratings] = await Promise.all([
    sql<Row>(
      "SELECT slug, item_id, brand, status, item, detail, price, mrp, stock, sort, sale, updated_at, updated_by FROM catalog_products WHERE status = 'live' ORDER BY sort, slug",
    ),
    sql<{ slug: string; rating: string; n: number }>(
      "SELECT product_slug AS slug, avg(rating) AS rating, count(*)::int AS n FROM reviews WHERE status = 'approved' AND product_slug IS NOT NULL GROUP BY 1",
    ),
  ]);
  const byRating = new Map(ratings.map((r) => [r.slug, { rating: Number(r.rating), count: r.n }]));
  const listed: CatalogItem[] = [];
  const details = new Map<string, ProductDetail>();
  const families = new Map<string, ProductDetail[]>();
  for (const r of rows) {
    if (studioProduct(r.slug)) continue;
    const p = present(r, byRating.get(r.slug));
    details.set(r.slug, p.detail);
    if (p.detail.variant) {
      const f = families.get(p.detail.variant.family) ?? [];
      f.push(p.detail);
      families.set(p.detail.variant.family, f);
    }
    if (p.item) listed.push(p.item);
  }
  const items = withBestsellers(collapseFamilies(listed, (i) => details.get(i.slug)?.variant));
  const byBrand = Object.fromEntries(BRANDS.map((b) => [b.slug, items.filter((i) => i.brand === b.slug)])) as Record<BrandSlug, CatalogItem[]>;
  return {
    items,
    byBrand,
    each: listed,
    details,
    totals: { products: listed.length, brands: LIVE_BRANDS.length, categories: CATEGORIES.length, subcategories: new Set(items.map((i) => i.sub)).size },
    families,
    updated: new Map(rows.map((r) => [r.slug, new Date(r.updated_at)])),
  };
}

/**
 * One shop card per listing family and colour, like a marketplace listing: the first member (in
 * catalogue order) stands for the rest. The card fits every car its members fit, shows the lowest
 * price as "From" when the members' prices differ, and is in stock while any member is. The other
 * members keep their own product pages, reached through the pickers on the page.
 *
 * Sellers' listings use it too (src/lib/server/marketplace.ts): `variantOf` says which family and
 * colour an item belongs to.
 */
export function collapseFamilies<T extends ShopItem>(items: T[], variantOf: (item: T) => ProductVariant | null | undefined): T[] {
  const groups = new Map<string, T[]>();
  const coloursOf = new Map<string, Set<string>>();
  for (const i of items) {
    const v = variantOf(i);
    if (!v) continue;
    const key = `${v.family}\u0000${v.colour ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), i]);
    coloursOf.set(v.family, (coloursOf.get(v.family) ?? new Set()).add(v.colour ?? ""));
  }
  const out: T[] = [];
  const done = new Set<string>();
  for (const i of items) {
    const v = variantOf(i);
    if (!v) {
      out.push(i);
      continue;
    }
    const key = `${v.family}\u0000${v.colour ?? ""}`;
    if (done.has(key)) continue;
    done.add(key);
    const members = groups.get(key) ?? [i];
    const prices = members.map((m) => m.price).filter((p): p is number => p !== null);
    const low = prices.length ? Math.min(...prices) : null;
    const lowItem = members.find((m) => m.price === low) ?? i;
    const live = members.filter((m) => m.buyable);
    const cars = new Set(members.map((m) => variantOf(m)?.car).filter(Boolean));
    // Each car's own member, so a card shown for a chosen car opens that car's product.
    const byCar: Record<string, FamilyMember> = {};
    for (const m of members) {
      for (const slug of m.fitment) {
        if (slug === "universal" || byCar[slug]) continue;
        byCar[slug] = { slug: m.slug, href: m.href, price: m.price, mrp: m.mrp, image: m.image, buyable: m.buyable, availability: m.availability };
      }
    }
    out.push({
      ...i,
      title: v.colour ? `${v.familyName} — ${v.colour}` : v.familyName,
      price: low,
      mrp: lowItem.mrp,
      priceFrom: new Set(prices).size > 1,
      tier: tierFor(low),
      hasOptions: members.length > 1,
      buyable: live.length > 0,
      availability: live.length > 0 ? "in-stock" : i.availability,
      fitment: [...new Set(members.flatMap((m) => m.fitment))],
      keywords: [...new Set(members.map((m) => m.keywords))].join(" "),
      badges: live.length > 0 ? i.badges.filter((b) => b !== "Out of stock") : i.badges,
      family: { cars: cars.size, colours: coloursOf.get(v.family)?.size ?? 1, colour: v.colour, members: members.length, byCar },
    });
  }
  return out;
}

export function catalogSnapshot(): Promise<CatalogSnapshot> {
  const c = shared.cached;
  if (c && Date.now() - c.checkedAt < CHECK_MS) return c.snap;
  if (shared.checking) return shared.checking;
  const checking = checkCatalog().finally(() => {
    if (shared.checking === checking) shared.checking = null;
  });
  return (shared.checking = checking);
}

/** The snapshot if nothing changed since it was made, else a new one. */
async function checkCatalog(): Promise<CatalogSnapshot> {
  const now = Date.now();
  const changes = shared.changes;
  const version = await catalogVersion();
  // Changed here while we asked: what we were told may already be old.
  if (shared.changes !== changes) return catalogSnapshot();
  if (shared.cached && shared.cached.version === version) {
    shared.cached.checkedAt = now;
    return shared.cached.snap;
  }
  const snap = load();
  shared.cached = { version, checkedAt: now, snap };
  snap.catch(() => {
    if (shared.cached?.snap === snap) shared.cached = null;
  });
  return snap;
}

export const getCatalog = async () => (await catalogSnapshot()).items;
export const catalogFor = async (brand: BrandSlug) => (await catalogSnapshot()).byBrand[brand] ?? [];
/** How many products a rule picks. A rule on what a card is (bestseller) finds cards only, so the larger number is it. */
export const countWhere = (snap: Pick<CatalogSnapshot, "items" | "each">, match: (i: CatalogItem) => boolean): number =>
  Math.max(snap.each.filter(match).length, snap.items.filter(match).length);
export const catalogTotals = async () => (await catalogSnapshot()).totals;
/** Products that fit a car; a listing family's card opens and prices that car's own product. */
export const itemsForModel = async (modelSlug: string) => (await getCatalog()).filter((i) => itemFits(i, modelSlug)).map((i) => forCar(i, modelSlug)).map((i) => (i.family ? { ...i, family: { ...i.family, members: 1 } } : i)); // here a card is this car's own product
export const getProductDetail = async (slug: string) => (await catalogSnapshot()).details.get(slug);
export const productDetails = async () => [...(await catalogSnapshot()).details.values()];
/** The listing families in the catalogue, for the Add product form's suggestions. */
export async function listFamilies(): Promise<{ family: string; familyName: string; members: number }[]> {
  const snap = await catalogSnapshot();
  return [...snap.families.entries()].map(([family, m]) => ({ family, familyName: m[0]?.variant?.familyName ?? family, members: m.length }));
}

/** Every live member of a product's listing family (itself included), or [] when it has none. */
export async function familyOf(slug: string): Promise<ProductDetail[]> {
  const snap = await catalogSnapshot();
  const family = snap.details.get(slug)?.variant?.family;
  return family ? (snap.families.get(family) ?? []) : [];
}

/** Same department+group first, then the rest of the department; never itself, never coming-soon. */
export async function relatedProducts(slug: string, limit = 8): Promise<CatalogItem[]> {
  const snap = await catalogSnapshot();
  const detail = snap.details.get(slug);
  if (!detail) return [];
  const pool = snap.items.filter((i) => i.slug !== slug && i.availability !== "coming-soon" && i.category === detail.department);
  return [...pool.filter((i) => i.group === detail.group), ...pool.filter((i) => i.group !== detail.group)].slice(0, limit);
}

/* ------------------------------------------------------------- stock (inside the order's transaction) */

/** The product slug of a house cart line id ("slug?rows=3" → "slug"). */
export const lineSlug = (ref: string) => ref.split("?")[0];

/**
 * Takes counted stock for the house lines of an order, inside its transaction. Lines whose product
 * is not counted pass. A line the shop can't cover throws 409 and the whole order rolls back.
 */
export async function takeHouseStock(q: Query, lines: { ref: string; title: string; qty: number }[]): Promise<void> {
  const want = new Map<string, { qty: number; title: string }>();
  for (const l of lines) {
    const slug = lineSlug(l.ref);
    const w = want.get(slug) ?? { qty: 0, title: l.title };
    w.qty += l.qty;
    want.set(slug, w);
  }
  // Fixed order avoids deadlocks between two orders.
  for (const [slug, w] of [...want].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const row = (await q<{ stock: number | null }>("SELECT stock FROM catalog_products WHERE slug = $1 FOR UPDATE", [slug]))[0];
    if (!row || row.stock === null) continue;
    if (row.stock < w.qty) throw new ApiError(409, "sold_out", row.stock === 0 ? `${w.title} just sold out.` : `Only ${row.stock} of ${w.title} left.`);
    await q("UPDATE catalog_products SET stock = stock - $2, updated_at = now() WHERE slug = $1", [slug, w.qty]);
  }
}

/** Puts an order's counted house stock back (the order was cancelled). Call once per cancellation. */
export async function restoreHouseStock(q: Query, orderId: string): Promise<void> {
  await q(
    `UPDATE catalog_products c SET stock = c.stock + s.qty, updated_at = now()
       FROM (SELECT split_part(product_ref, '?', 1) AS slug, sum(qty)::int AS qty
               FROM order_items WHERE order_id = $1 AND product_kind = 'house' GROUP BY 1) s
      WHERE c.slug = s.slug AND c.stock IS NOT NULL`,
    [orderId],
  );
}

/** One product as its seller edits it: the stored row, and what shoppers see of it. */
export type HouseRow = Row & { shown: { availability: ProductDetail["availability"]; buyable: boolean } };

/** Every product of Riderzpro's own range, hidden ones too, in shop order. */
export async function houseRows(slug?: string): Promise<HouseRow[]> {
  if (!shared.importedOnce) {
    await importCatalogFromFiles();
    shared.importedOnce = true;
  }
  const rows = await sql<Row>(
    `SELECT slug, item_id, brand, status, item, detail, price, mrp, stock, sort, sale, updated_at, updated_by FROM catalog_products ${slug ? "WHERE slug = $1" : ""} ORDER BY sort, slug`,
    slug ? [slug] : [],
  );
  return rows.map((r) => {
    const { detail } = present(r, undefined);
    const buyable = r.status === "live" && detail.price !== null && detail.indexable && (detail.availability === "in-stock" || detail.availability === "made-to-order");
    return { ...r, shown: { availability: detail.availability, buyable } };
  });
}

/* ------------------------------------------------------------- admin */

export type AdminCatalogRow = {
  slug: string;
  brand: string;
  title: string;
  code: string | null;
  department: string;
  status: "live" | "hidden";
  listed: boolean;
  price: number | null;
  mrp: number | null;
  stock: number | null;
  image: string | null;
  updatedAt: string;
  updatedBy: string | null;
};

const ADMIN_PAGE = 50;

/** Products for /admin/products: search by title, code or slug; filter by brand and stock. */
export async function listCatalogAdmin(opts: { q?: string; brand?: string; filter?: string; page?: number }): Promise<{ rows: AdminCatalogRow[]; total: number; counts: Record<string, number> }> {
  if (!shared.importedOnce) {
    await importCatalogFromFiles();
    shared.importedOnce = true;
  }
  const term = opts.q?.trim().toLowerCase().slice(0, 80) || null;
  const where = `($1::text IS NULL OR lower(detail->>'title') LIKE '%' || $1 || '%' OR lower(COALESCE(detail->>'code','')) LIKE '%' || $1 || '%' OR slug LIKE '%' || $1 || '%')
     AND ($2::text IS NULL OR brand = $2)
     AND (CASE $3::text WHEN 'hidden' THEN status = 'hidden' WHEN 'counted' THEN stock IS NOT NULL WHEN 'out' THEN stock = 0
                        WHEN 'low' THEN stock IS NOT NULL AND stock <= 3 WHEN 'noprice' THEN price IS NULL ELSE true END)`;
  const params = [term, opts.brand || null, opts.filter || null];
  const page = Math.max(0, (opts.page ?? 1) - 1);
  const [rows, total, counts] = await Promise.all([
    sql<Row>(`SELECT slug, item_id, brand, status, item, detail, price, mrp, stock, sort, sale, updated_at, updated_by FROM catalog_products WHERE ${where} ORDER BY sort, slug LIMIT ${ADMIN_PAGE} OFFSET ${page * ADMIN_PAGE}`, params),
    sql<{ n: number }>(`SELECT count(*)::int AS n FROM catalog_products WHERE ${where}`, params),
    sql<{ k: string; n: number }>(
      `SELECT 'all' AS k, count(*)::int AS n FROM catalog_products
       UNION ALL SELECT 'hidden', count(*)::int FROM catalog_products WHERE status = 'hidden'
       UNION ALL SELECT 'counted', count(*)::int FROM catalog_products WHERE stock IS NOT NULL
       UNION ALL SELECT 'out', count(*)::int FROM catalog_products WHERE stock = 0
       UNION ALL SELECT 'low', count(*)::int FROM catalog_products WHERE stock IS NOT NULL AND stock <= 3
       UNION ALL SELECT 'noprice', count(*)::int FROM catalog_products WHERE price IS NULL`,
    ),
  ]);
  return {
    rows: rows.map((r) => {
      const img = r.detail.images[0];
      return {
        slug: r.slug,
        brand: r.brand,
        title: r.detail.title,
        code: r.detail.code,
        department: r.detail.department,
        status: r.status,
        listed: r.item !== null,
        price: r.price,
        mrp: r.mrp,
        stock: r.stock,
        image: img?.kind === "remote" ? img.src : null,
        updatedAt: new Date(r.updated_at).toISOString(),
        updatedBy: r.updated_by,
      };
    }),
    total: total[0]?.n ?? 0,
    counts: Object.fromEntries(counts.map((c) => [c.k, c.n])),
  };
}

const money = z.number().int().min(0).max(10_000_000).nullable();
export const catalogEditSchema = z
  .object({
    price: money,
    mrp: money,
    stock: z.number().int().min(0).max(1_000_000).nullable(),
    status: z.enum(["live", "hidden"]),
  })
  .refine((v) => v.price === null || v.mrp === null || v.price <= v.mrp, { path: ["price"], message: "The price can't be above the MRP" });

/** The admin changes a product's price, MRP, stock count or live/hidden. */
export async function updateCatalogProduct(slug: string, input: z.infer<typeof catalogEditSchema>, actor: string, ip: string): Promise<void> {
  const before = (await sql<{ price: number | null; mrp: number | null; stock: number | null; status: string }>(
    "SELECT price, mrp, stock, status FROM catalog_products WHERE slug = $1",
    [slug],
  ))[0];
  if (!before) throw new ApiError(404, "not_found", "Product not found.");
  await sql("UPDATE catalog_products SET price = $2, mrp = $3, stock = $4, status = $5, updated_at = now(), updated_by = $6 WHERE slug = $1", [
    slug,
    input.price,
    input.mrp,
    input.stock,
    input.status,
    actor,
  ]);
  await audit({ type: "admin", id: actor }, "catalog.update", { ip, detail: { slug, before, after: input } });
  invalidateCatalog();
}

/** Department of each product slug, hidden ones too (an old order's invoice still needs its tax class). */
export async function departmentsFor(slugs: string[], q: Query = sql): Promise<Map<string, string>> {
  if (slugs.length === 0) return new Map();
  const rows = await q<{ slug: string; department: string }>(
    "SELECT slug, detail->>'department' AS department FROM catalog_products WHERE slug = ANY($1::text[])",
    [[...new Set(slugs)]],
  );
  return new Map(rows.map((r) => [r.slug, r.department]));
}

/** The cars or bikes that have a cover of their own, by name, each with the page that stands for it (leadSlug). */
export async function coverModels(vehicle: "car" | "bike"): Promise<{ car: string; slug: string; title: string }[]> {
  const found = new Map<string, { car: string; slug: string; title: string }>();
  for (const members of (await catalogSnapshot()).families.values()) {
    for (const m of members) {
      const v = m.variant;
      if (!v?.car || !m.indexable || found.has(v.car) || !/\bcovers?\b/i.test(v.familyName) || vehicleWord(v.familyName) !== vehicle || m.department !== "covers-guards") continue;
      found.set(v.car, { car: v.car, slug: leadSlug(members, m), title: modelTitle(v) });
    }
  }
  return [...found.values()].sort((a, b) => a.car.localeCompare(b.car));
}
