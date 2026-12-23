import "server-only";

import { DatabaseNotConfigured, sql } from "@/lib/db/client";
import { DEPARTMENT_BY_SLUG, type DepartmentSlug } from "@/lib/data/taxonomy";
import { tierFor, type ShopItem } from "@/lib/catalog/types";
import { normalizeBrand } from "@/lib/catalog/brand-normalize";
import { sellerOnSaleNow } from "@/lib/catalog/on-sale";
import {
  fileHref,
  storeHref,
  vendorProductHref,
  type PartType,
  type SellerType,
  type VendorOnboarding,
  type VendorVariant,
} from "@/lib/vendor/types";
import { LIVE_PRODUCT_WHERE, type VendorProductRow } from "./vendor-products";
import { collapseFamilies } from "./catalog";
import { findModelBySlug } from "@/lib/data/vehicles";
import type { ProductVariant } from "@/lib/store/types";
import { sellerCoversOnly } from "./site-settings";

/**
 * THE MARKETPLACE READ SIDE
 *
 * What shoppers see of approved sellers: live products projected into the shop's
 * `CatalogItem` shape, vendor product pages and public storefronts. Every product
 * query goes through `LIVE_PRODUCT_WHERE`. Every function degrades to empty/null
 * when there is no database, so the house shop keeps working without one.
 *
 * Only public fields leave this file. Never email, mobile, legal or tax ids,
 * bank details or address lines.
 */

/* ------------------------------------------------------------------ types */

export type SellerRef = { id: string; name: string; slug: string };

export type PublicStore = {
  id: string;
  name: string;
  slug: string;
  description: string;
  logo: string | null;
  banner: string | null;
  departments: DepartmentSlug[];
  brands: string[];
  sellerType: SellerType | null;
  pickupCity: string | null;
  pickupState: string | null;
  handlingDays: number | null;
  shipsTo: "pan_india" | "own_state" | null;
  acceptsReturns: boolean | null;
  returnWindowDays: number | null;
  gstRegistered: boolean;
  /** ISO date the store was approved. */
  approvedAt: string | null;
  /** Riderzpro's own store: it lists the site's own range, and nobody vetted it but itself. */
  house: boolean;
};

export type PublicVendorProduct = {
  id: string;
  slug: string;
  title: string;
  brand: string;
  department: DepartmentSlug;
  groupSlug: string;
  groupName: string;
  partType: PartType;
  sku: string;
  mrp: number;
  price: number;
  stock: number;
  /** Held back as "Coming soon" on the website (src/lib/catalog/on-sale.ts): shown, not buyable. */
  comingSoon: boolean;
  warrantyMonths: number | null;
  summary: string | null;
  highlights: string[];
  specs: { label: string; value: string }[];
  fitment: string[];
  /** Image file ids (use `fileHref`). */
  images: string[];
  /** Set when the product is one option of a listing; `carName` reads "Hyundai Creta". */
  variant: PublicVariant | null;
  approvedAt: string | null;
  updatedAt: string;
};

export type PublicVariant = Omit<VendorVariant, "family"> & { family: string; carName: string | null };

/** One option of a listing as its picker needs it: where it goes, its price and whether it can be bought. */
export type ListingOption = {
  slug: string;
  href: string;
  colour: string | null;
  size: string | null;
  carName: string | null;
  price: number;
  mrp: number;
  /** In stock and not held back as "Coming soon". */
  buyable: boolean;
};

export type LiveVendorProductPage = { product: PublicVendorProduct; seller: PublicStore; options: ListingOption[] };

/* --------------------------------------------------------------- plumbing */

/** Runs a read; a missing or unreachable database means "no marketplace", never an error page. */
async function safely<T>(fallback: T, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (!(err instanceof DatabaseNotConfigured)) {
      console.error("[marketplace] read failed:", err instanceof Error ? err.message : "unknown error");
    }
    return fallback;
  }
}

type ListedRow = VendorProductRow & {
  v_id: string;
  v_store_name: string | null;
  v_slug: string | null;
};
type JoinedRow = ListedRow & {
  v_approved_at: Date | null;
  v_onboarding: VendorOnboarding | null;
};

const JOINED_COLUMNS = `p.*, v.id AS v_id, v.store_name AS v_store_name, v.slug AS v_slug,
  v.approved_at AS v_approved_at, v.onboarding AS v_onboarding`;

/** Lists don't need the seller's whole application with every product. */
const LISTED_COLUMNS = "p.*, v.id AS v_id, v.store_name AS v_store_name, v.slug AS v_slug";
/** Far above today's number: a stop for the server's memory, not a page size. Reaching it is logged. */
const MOST_LISTED = 5_000;

const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);

const carName = (slug: string | null) => {
  if (!slug) return null;
  const m = findModelBySlug(slug);
  return m ? `${m.brand} ${m.name}` : null;
};

function publicVariant(v: VendorVariant | null): PublicVariant | null {
  return v ? { ...v, carName: carName(v.car) } : null;
}

/**
 * A seller's listing as a shop family (see collapseFamilies): keyed by the seller too, since two
 * sellers may use the same listing name. A size has no card of its own: it is chosen on the page.
 */
function shopVariant(vendorId: string, v: VendorVariant | null): ProductVariant | null {
  return v ? { family: `seller:${vendorId}:${v.family}`, familyName: v.listing, car: carName(v.car), colour: v.colour } : null;
}

function groupName(department: DepartmentSlug, group: string): string {
  return DEPARTMENT_BY_SLUG[department]?.groups.find((g) => g.slug === group)?.name ?? group;
}

function toPublicStore(r: {
  id: string;
  store_name: string | null;
  slug: string | null;
  approved_at: Date | null;
  onboarding: VendorOnboarding | null;
  house?: boolean;
}): PublicStore | null {
  if (!r.slug || !r.store_name) return null;
  const o = r.onboarding ?? {};
  const store = o.store;
  const ship = o.shipping;
  return {
    id: r.id,
    name: r.store_name,
    slug: r.slug,
    description: store?.description ?? "",
    logo: store?.logoFileId ?? null,
    banner: store?.bannerFileId ?? null,
    departments: store?.departments ?? [],
    brands: (store?.brands ?? []).map((b) => b.name),
    sellerType: store?.sellerType ?? null,
    pickupCity: ship?.pickup?.city ?? null,
    pickupState: ship?.pickup?.state ?? null,
    handlingDays: ship?.handlingDays ?? null,
    shipsTo: ship?.shipsTo ?? null,
    acceptsReturns: ship ? ship.acceptsReturns : null,
    returnWindowDays: ship?.acceptsReturns ? ship.returnWindowDays : null,
    gstRegistered: Boolean(o.tax && !o.tax.gstExempt && o.tax.gstin),
    approvedAt: iso(r.approved_at),
    house: r.house === true,
  };
}

function toPublicProduct(r: VendorProductRow, coversOnly: boolean): PublicVendorProduct {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    brand: r.brand,
    department: r.department,
    groupSlug: r.group_slug,
    groupName: groupName(r.department, r.group_slug),
    partType: r.part_type,
    sku: r.sku,
    mrp: r.mrp,
    price: r.price,
    stock: r.stock,
    // 0 stock shows "Out of stock", not Coming soon.
    comingSoon: r.stock > 0 && !sellerOnSaleNow(coversOnly, { department: r.department, group: r.group_slug, title: r.title }),
    warrantyMonths: r.warranty_months,
    summary: r.summary,
    highlights: r.highlights ?? [],
    specs: r.specs ?? [],
    fitment: r.fitment ?? [],
    images: r.images ?? [],
    variant: publicVariant(r.variant ?? null),
    approvedAt: iso(r.approved_at),
    updatedAt: iso(r.updated_at)!,
  };
}

/** The shop item for one live product. `buyable` means "has stock"; out-of-stock items stay listed. */
function toShopItem(r: ListedRow, coversOnly: boolean): ShopItem | null {
  if (!r.v_slug || !r.v_store_name) return null;
  const inStock = r.stock > 0;
  // 0 stock shows "Out of stock", not Coming soon.
  const held = inStock && !sellerOnSaleNow(coversOnly, { department: r.department, group: r.group_slug, title: r.title });
  const href = vendorProductHref(r.v_slug, r.slug);
  const sub = groupName(r.department, r.group_slug);
  const first = r.images?.[0];
  // One brand, one key: a seller's "RECOIL" files under the house brand, not a second "RECOIL".
  const brand = normalizeBrand(r.brand);
  return {
    id: `mp:${r.slug}`,
    // A seller's own brand text not in the house registry is keyed `mp-…`. See `ShopItem`.
    brand: brand.key,
    brandName: brand.name,
    slug: r.slug,
    href,
    hasOptions: false,
    title: r.title,
    code: r.sku,
    category: r.department,
    group: r.group_slug,
    oe: r.part_type === "oem",
    sub,
    price: r.price,
    mrp: r.mrp > r.price ? r.mrp : null,
    priceFrom: false,
    tier: tierFor(r.price),
    image: first
      ? { kind: "remote", src: fileHref(first), alt: r.title, fit: "contain", tone: "light" }
      : { kind: "none" },
    rating: null,
    reviews: null,
    fitment: r.fitment ?? [],
    availability: held ? "coming-soon" : inStock ? "in-stock" : "out-of-stock",
    buyable: inStock && !held,
    installation: false,
    bestseller: false,
    badges: ["Marketplace"],
    keywords: `${r.brand} ${r.v_store_name} ${r.sku} ${sub} ${r.summary ?? ""}`.toLowerCase(),
    seller: { id: r.v_id, name: r.v_store_name, slug: r.v_slug },
  };
}

/* ---------------------------------------------------------------- queries */

const KEEP_MS = 1_000;
// On globalThis for the same reason as the catalogue's snapshot (./catalog.ts).
type Recent = Map<string, { at: number; items: Promise<ShopItem[]> }>;
const recent: Recent = ((globalThis as { __riderzproVendorItems?: Recent }).__riderzproVendorItems ??= new Map());

/**
 * Every live product of every approved seller, as shop items.
 * Newest approvals first (the shop's "popular" sort keeps this order after the house items).
 * Kept for a second, like the catalogue: a change by a seller or the team shows within that time.
 */
export function liveVendorItems(opts: { department?: DepartmentSlug; vendorId?: string } = {}): Promise<ShopItem[]> {
  const key = `${opts.department ?? ""}|${opts.vendorId ?? ""}`;
  const now = Date.now();
  const kept = recent.get(key);
  if (kept && now - kept.at < KEEP_MS) return kept.items;
  for (const [k, v] of recent) if (now - v.at >= KEEP_MS) recent.delete(k);
  const items = readVendorItems(opts);
  recent.set(key, { at: now, items });
  return items;
}

async function readVendorItems(opts: { department?: DepartmentSlug; vendorId?: string }): Promise<ShopItem[]> {
  return safely<ShopItem[]>([], async () => {
    const params: unknown[] = [];
    let where = `${LIVE_PRODUCT_WHERE} AND v.slug IS NOT NULL`;
    if (opts.department) {
      params.push(opts.department);
      where += ` AND p.department = $${params.length}`;
    }
    if (opts.vendorId) {
      params.push(opts.vendorId);
      where += ` AND p.vendor_id = $${params.length}`;
    }
    const rows = await sql<ListedRow>(
      `SELECT ${LISTED_COLUMNS} FROM vendor_products p JOIN vendors v ON v.id = p.vendor_id
       WHERE ${where} ORDER BY p.approved_at DESC NULLS LAST, p.created_at DESC LIMIT ${MOST_LISTED}`,
      params,
    );
    if (rows.length === MOST_LISTED) console.error(`[marketplace] more than ${MOST_LISTED} live seller products: the oldest are not listed`);
    const coversOnly = await sellerCoversOnly();
    const variants = new Map(rows.map((r) => [`mp:${r.slug}`, shopVariant(r.vendor_id, r.variant ?? null)]));
    const items = rows.map((r) => toShopItem(r, coversOnly)).filter((i): i is NonNullable<typeof i> => i !== null);
    // One card per listing and colour, like Riderzpro's own covers.
    return collapseFamilies(items, (i) => variants.get(i.id));
  });
}

/** One live product on a seller's page, or null unless the visibility gate passes and the seller matches. */
export async function liveVendorProduct(vendorSlug: string, productSlug: string): Promise<LiveVendorProductPage | null> {
  return safely<LiveVendorProductPage | null>(null, async () => {
    const r = (
      await sql<JoinedRow & { v_status: string }>(
        `SELECT ${JOINED_COLUMNS}, v.status AS v_status FROM vendor_products p JOIN vendors v ON v.id = p.vendor_id
         WHERE ${LIVE_PRODUCT_WHERE} AND v.slug = $1 AND p.slug = $2`,
        [vendorSlug, productSlug],
      )
    )[0];
    if (!r) return null;
    const seller = toPublicStore({
      id: r.v_id,
      store_name: r.v_store_name,
      slug: r.v_slug,
      approved_at: r.v_approved_at,
      onboarding: r.v_onboarding,
    });
    if (!seller) return null;
    const coversOnly = await sellerCoversOnly();
    const product = toPublicProduct(r, coversOnly);
    const family = r.variant?.family;
    const options: ListingOption[] = family
      ? (
          await sql<VendorProductRow>(
            `SELECT p.* FROM vendor_products p JOIN vendors v ON v.id = p.vendor_id
             WHERE ${LIVE_PRODUCT_WHERE} AND p.vendor_id = $1 AND p.variant->>'family' = $2
             ORDER BY p.approved_at, p.created_at LIMIT 200`,
            [r.vendor_id, family],
          )
        ).map((m) => {
          const pub = toPublicProduct(m, coversOnly);
          return {
            slug: m.slug,
            href: vendorProductHref(seller.slug, m.slug),
            colour: m.variant?.colour ?? null,
            size: m.variant?.size ?? null,
            carName: carName(m.variant?.car ?? null),
            price: m.price,
            mrp: m.mrp,
            buyable: m.stock > 0 && !pub.comingSoon,
          };
        })
      : [];
    return { product, seller, options };
  });
}

/** A storefront a shopper may see: the seller is approved. Public fields only. */
export async function publicStore(slug: string): Promise<PublicStore | null> {
  return safely<PublicStore | null>(null, async () => {
    const r = (
      await sql<{
        id: string;
        store_name: string | null;
        slug: string | null;
        approved_at: Date | null;
        onboarding: VendorOnboarding | null;
        house: boolean;
      }>(
        "SELECT id, store_name, slug, approved_at, onboarding, house FROM vendors WHERE slug = $1 AND status = 'approved'",
        [slug],
      )
    )[0];
    return r ? toPublicStore(r) : null;
  });
}

/** Sitemap feed: storefronts and live product URLs. */
export async function marketplaceUrls(): Promise<{ path: string; lastModified: Date | null }[]> {
  return safely([], async () => {
    const stores = await sql<{ slug: string; approved_at: Date | null }>(
      "SELECT slug, approved_at FROM vendors WHERE status = 'approved' AND slug IS NOT NULL",
    );
    const products = await sql<{ vslug: string; slug: string; updated_at: Date }>(
      `SELECT v.slug AS vslug, p.slug, p.updated_at FROM vendor_products p JOIN vendors v ON v.id = p.vendor_id
       WHERE ${LIVE_PRODUCT_WHERE} AND v.slug IS NOT NULL LIMIT 5000`,
    );
    return [
      ...stores.map((s) => ({ path: storeHref(s.slug), lastModified: s.approved_at })),
      ...products.map((p) => ({ path: vendorProductHref(p.vslug, p.slug), lastModified: p.updated_at })),
    ];
  });
}

/** A seller's product as a cart shows it. */
export type VendorLineInfo = { slug: string; title: string; brand: string; image: string | null; price: number; mrp: number; seller: SellerRef };

/** The live products behind some marketplace cart lines (by product slug). Ones no longer sold are left out. */
export async function vendorLineInfo(slugs: string[]): Promise<Map<string, VendorLineInfo>> {
  if (!slugs.length) return new Map();
  const rows = await sql<JoinedRow>(
    `SELECT ${JOINED_COLUMNS} FROM vendor_products p JOIN vendors v ON v.id = p.vendor_id WHERE ${LIVE_PRODUCT_WHERE} AND p.slug = ANY($1)`,
    [slugs],
  );
  return new Map(
    rows.flatMap((r) =>
      r.v_slug && r.v_store_name
        ? [[r.slug, { slug: r.slug, title: r.title, brand: r.brand, image: r.images?.[0] ?? null, price: r.price, mrp: r.mrp, seller: { id: r.v_id, name: r.v_store_name, slug: r.v_slug } }]]
        : [],
    ),
  );
}
