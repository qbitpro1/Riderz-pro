import "server-only";

import type { CatalogItem } from "@/lib/catalog/types";
import { tierFor } from "@/lib/catalog/types";
import { sql, sqlOne, transaction } from "@/lib/db/client";
import { DEPARTMENTS, DEPARTMENT_BY_SLUG, type DepartmentSlug } from "@/lib/data/taxonomy";
import { SITE } from "@/lib/data/site";
import { MAX_PHOTOS } from "@/lib/catalog/listing-import";
import { INSTALL_MODES, installMode, type InstallMode } from "@/lib/store/install";
import type { ProductDetail, ProductImage } from "@/lib/store/types";
import { BUSINESS_TYPES, type VendorSelf } from "@/lib/vendor/types";
import { mobileSchema, emailSchema, passwordSchema } from "@/lib/vendor/validators";
import { z } from "@/lib/zod";
import { houseRows, invalidateCatalog, type HouseRow } from "./catalog";
import { ApiError } from "./http";
import { ownPartStatus, type OwnPart, type OwnPartMove } from "@/lib/orders/own-part";
import { adminChangeOrderStatus, AWAITING_PAYMENT_SQL, moveOwnPart, OWN_PART_COLS, toOwnPart, UPI_PROOF_SQL, upiPaid, type OwnPartRow, type UpiProofRow } from "./orders";
import { hashPassword, newId } from "./security";
import { CAN_SELL, endAllSessions, requireVendor } from "./session";
import { audit } from "./vendors";

/**
 * RIDERZPRO AS A SELLER
 *
 * Riderzpro's own range is sold by a seller like any other: it has a store page, a login and the seller
 * panel. Two things set it apart (vendors.house): its products are the site's own catalogue
 * (catalog_products), so options, made-to-order and page addresses stay as they are, and its changes go
 * live at once, because nobody reviews Riderzpro but Riderzpro. It earns no payouts and pays no commission.
 *
 * The seller is made once, by the owner, on Admin → Riderzpro store, who also chooses its password there.
 */

export const HOUSE_SLUG = "riderzpro";
const HOUSE_NAME = "Riderzpro";

export const houseLoginSchema = z.object({ email: emailSchema, mobile: mobileSchema, fullName: z.string().trim().min(2, "Enter a name").max(80), businessType: z.enum(BUSINESS_TYPES, { error: "Pick the business type" }), password: passwordSchema });

export type HouseStatus = { id: string; email: string; mobile: string; fullName: string; businessType: string; products: number } | null;

export async function houseStatus(): Promise<HouseStatus> {
  const v = await sqlOne<{ id: string; email: string; mobile: string; full_name: string; business_type: string; n: number }>(
    "SELECT v.id, v.email, v.mobile, v.full_name, v.business_type, (SELECT count(*)::int FROM catalog_products c WHERE c.vendor_id = v.id) AS n FROM vendors v WHERE v.house",
  );
  return v ? { id: v.id, email: v.email, mobile: v.mobile, fullName: v.full_name, businessType: v.business_type, products: v.n } : null;
}

/** Makes the seller and gives it the whole range, or changes its login. Every session of it ends. */
export async function saveHouseLogin(input: z.output<typeof houseLoginSchema>, by: { email: string }, ip: string): Promise<HouseStatus> {
  await houseRows(HOUSE_SLUG); // the range is in the database before it gets its owner
  const hash = await hashPassword(input.password);
  const id = await transaction(async (q) => {
    const clash = (await q<{ email: string }>("SELECT email FROM vendors WHERE NOT house AND (lower(email) = lower($1) OR mobile = $2)", [input.email, input.mobile]))[0];
    if (clash) {
      const field = clash.email.toLowerCase() === input.email.toLowerCase() ? "email" : "mobile";
      throw new ApiError(409, "taken", "Another seller already uses that login.", { [field]: "Another seller already uses this" });
    }
    const old = (await q<{ id: string }>("SELECT id FROM vendors WHERE house FOR UPDATE"))[0];
    if (old) {
      await q("UPDATE vendors SET email = $2, mobile = $3, full_name = $4, password_hash = $5, business_type = $6, updated_at = now() WHERE id = $1", [old.id, input.email, input.mobile, input.fullName, hash, input.businessType]);
    } else if ((await q("SELECT 1 FROM vendors WHERE slug = $1 OR lower(store_name) = lower($2)", [HOUSE_SLUG, HOUSE_NAME]))[0]) {
      throw new ApiError(409, "taken", "Another seller already has the name Riderzpro. Rename that store first.");
    }
    const vendorId = old?.id ?? newId("ven");
    if (!old) {
      const onboarding = {
        store: { storeName: HOUSE_NAME, slug: HOUSE_SLUG, description: SITE.description, sellerType: "Manufacturer", departments: DEPARTMENTS.map((d) => d.slug), brands: [{ name: HOUSE_NAME }] },
      };
      await q(
        `INSERT INTO vendors (id, email, mobile, password_hash, full_name, business_type, status, house, store_name, slug, onboarding, commission_rate,
                              email_verified_at, mobile_verified_at, submitted_at, approved_at, approved_by)
         VALUES ($1,$2,$3,$4,$5,$10,'approved',true,$6,$7,$8::jsonb,0,now(),now(),now(),now(),$9)`,
        [vendorId, input.email, input.mobile, hash, input.fullName, HOUSE_NAME, HOUSE_SLUG, JSON.stringify(onboarding), by.email, input.businessType],
      );
    }
    await q("UPDATE catalog_products SET vendor_id = $1 WHERE vendor_id IS NULL", [vendorId]);
    await audit({ type: "admin", id: by.email }, old ? "house.login_changed" : "house.created", { vendorId, ip }, q);
    return vendorId;
  });
  await endAllSessions(id);
  return houseStatus();
}

/** Riderzpro's own seller account, for the routes only it may use. */
export async function requireHouse(): Promise<VendorSelf> {
  const vendor = await requireVendor(CAN_SELL);
  if (!vendor.house) throw new ApiError(403, "not_allowed", "This is only for the Riderzpro store.");
  return vendor;
}

/* --------------------------------------------------------------- products */

export type HouseState = "selling" | "soon" | "out" | "no_price" | "hidden";

export type HouseProduct = {
  slug: string;
  title: string;
  code: string | null;
  brand: string;
  department: DepartmentSlug;
  groupName: string;
  price: number | null;
  mrp: number | null;
  /** null: not counted (made to order, or the supplier's stock). */
  stock: number | null;
  status: "live" | "hidden";
  sale: "on" | "off";
  install: { mode: InstallMode; price: number | null };
  /** What a shopper sees now. */
  state: HouseState;
  photo: ProductImage | null;
};

export type HouseProductFull = HouseProduct & {
  group: string;
  sub: string;
  summary: string;
  highlights: string[];
  specs: { label: string; value: string }[];
  fitment: string[];
  warranty: string;
  delivery: string;
  madeToOrder: boolean;
  photos: ProductImage[];
  options: ProductDetail["options"];
};

const stateOf = (r: HouseRow): HouseState =>
  r.status === "hidden" ? "hidden" : r.stock === 0 ? "out" : r.price === null ? "no_price" : r.shown.buyable ? "selling" : "soon";

function toProduct(r: HouseRow): HouseProduct {
  const d = r.detail;
  return {
    slug: r.slug, title: d.title, code: d.code, brand: d.brandName, department: d.department, groupName: d.groupName,
    price: r.price, mrp: r.mrp, stock: r.stock, status: r.status, sale: r.sale, install: { mode: installMode(d), price: d.installation?.price ?? null }, state: stateOf(r), photo: d.images[0] ?? null,
  };
}

export async function houseProducts(): Promise<HouseProduct[]> {
  return (await houseRows()).map(toProduct);
}

export async function houseProduct(slug: string): Promise<HouseProductFull | null> {
  const r = (await houseRows(slug))[0];
  if (!r) return null;
  const d = r.detail;
  return {
    ...toProduct(r), group: d.group, sub: r.item?.sub ?? d.groupName, summary: d.summary ?? "", highlights: d.highlights, specs: d.specs, fitment: d.fitment,
    warranty: d.warranty && d.warranty !== "—" ? d.warranty : "", delivery: d.delivery ?? "", madeToOrder: d.availability === "made-to-order",
    photos: d.images, options: d.options,
  };
}

const line = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer`);
const money = z.number().int().min(0).max(10_000_000).nullable();

export const houseEditSchema = z
  .object({
    price: money,
    mrp: money,
    stock: z.number().int().min(0).max(1_000_000).nullable(),
    /** The count the page showed. If orders took some since, the edit is refused instead of undoing them. */
    stockWas: z.number().int().min(0).nullable(),
    status: z.enum(["live", "hidden"]),
    sale: z.enum(["on", "off"]),
    title: line(200).min(3, "Enter the product name"),
    code: line(64).nullable(),
    department: z.enum(DEPARTMENTS.map((d) => d.slug) as [DepartmentSlug, ...DepartmentSlug[]]),
    group: line(60).min(1),
    summary: line(4000),
    highlights: z.array(line(300).min(1)).max(12),
    specs: z.array(z.object({ label: line(60).min(1), value: line(200).min(1) })).max(30),
    fitment: z.array(line(60).min(1)).max(200),
    warranty: line(200),
    delivery: line(200),
    madeToOrder: z.boolean(),
    /** "offered" needs its price: the shopper is shown it and pays it with the product. */
    install: z.object({ mode: z.enum(INSTALL_MODES), price: money }),
    /** In order: a number keeps that photo of the product, an id adds one uploaded just now. */
    photos: z.array(z.union([z.number().int().min(0).max(100), z.string().regex(/^fil_[A-Za-z0-9_-]{10,40}$/)])).max(Math.max(MAX_PHOTOS, 20)),
    options: z.array(z.object({ id: z.string().max(80), values: z.array(z.object({ id: z.string().max(80), priceDelta: z.number().int().min(-1_000_000).max(1_000_000), available: z.boolean() })).max(60) })).max(20),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to change");
export type HouseEdit = z.output<typeof houseEditSchema>;

/** Changes one product, live at once. Only what is sent changes. */
export async function updateHouseProduct(vendor: VendorSelf, slug: string, e: HouseEdit, ip: string): Promise<HouseProductFull> {
  await transaction(async (q) => {
    const r = (await q<HouseRow>("SELECT slug, status, item, detail, price, mrp, stock, sale FROM catalog_products WHERE slug = $1 FOR UPDATE", [slug]))[0];
    if (!r) throw new ApiError(404, "not_found", "Product not found.");
    const price = e.price === undefined ? r.price : e.price;
    const mrp = e.mrp === undefined ? r.mrp : e.mrp;
    if (price !== null && mrp !== null && price > mrp) throw new ApiError(400, "invalid", "The price can't be above the MRP.", { price: "The price can't be above the MRP" });
    const sale = e.sale ?? r.sale;
    if (e.stock !== undefined && e.stockWas !== undefined && e.stock !== r.stock && e.stockWas !== r.stock) {
      throw new ApiError(409, "stock_changed", `Orders changed the stock while you were editing: it is ${r.stock ?? "not counted"} now. Check it and save again.`, { stock: `Now ${r.stock ?? "not counted"}` });
    }

    const d: ProductDetail = { ...r.detail };
    if (e.title !== undefined) d.title = e.title;
    if (e.code !== undefined) d.code = e.code || null;
    if (e.department !== undefined || e.group !== undefined) {
      const dept = DEPARTMENT_BY_SLUG[e.department ?? d.department];
      const group = dept.groups.find((g) => g.slug === (e.group ?? d.group));
      if (!group) throw new ApiError(400, "invalid", "Choose a group of that department.", { group: "Choose a group" });
      Object.assign(d, { department: dept.slug, group: group.slug, groupName: group.name });
    }
    if (e.summary !== undefined) d.summary = e.summary || null;
    if (e.highlights) d.highlights = e.highlights;
    if (e.specs) d.specs = e.specs;
    if (e.fitment) d.fitment = [...new Set(e.fitment)];
    if (e.warranty !== undefined) d.warranty = e.warranty || null;
    if (e.delivery !== undefined) d.delivery = e.delivery || null;
    if (e.madeToOrder !== undefined && e.madeToOrder !== (d.availability === "made-to-order")) d.availability = e.madeToOrder ? "made-to-order" : "in-stock";
    if (e.install) {
      if (e.install.mode === "offered" && e.install.price === null) throw new ApiError(400, "invalid", "Set the installation price, or choose another installation option.", { install: "Set the installation price" });
      d.installMode = e.install.mode;
      d.installation = e.install.mode === "offered" ? { price: e.install.price, time: d.installation?.time ?? null } : null;
    }
    if (e.photos) {
      const added = e.photos.filter((p): p is string => typeof p === "string");
      const mine = new Set((await q<{ id: string }>("SELECT id FROM files WHERE id = ANY($1) AND kind = 'catalog_photo'", [added])).map((f) => f.id));
      d.images = e.photos.map((p): ProductImage => {
        const kept = typeof p === "number" ? r.detail.images[p] : undefined;
        if (kept) return kept;
        if (typeof p === "string" && mine.has(p)) return { kind: "remote", src: `/api/files/${p}`, alt: d.title, fit: "contain", tone: "light" };
        throw new ApiError(400, "invalid", "A photo is missing. Upload it again.", { photos: "Upload the photo again" });
      });
    }
    if (e.options) {
      // Names and choices come from the maker's list; what each adds and whether it can be had is the seller's.
      d.options = d.options.map((o) => {
        const eo = e.options!.find((x) => x.id === o.id);
        return !eo ? o : { ...o, values: o.values.map((v) => { const ev = eo.values.find((x) => x.id === v.id); return ev ? { ...v, priceDelta: ev.priceDelta, available: ev.available } : v; }) };
      });
      if (d.options.some((o) => o.values.every((v) => !v.available))) throw new ApiError(400, "invalid", "Leave at least one choice available for each option, or hide the product.");
    }
    d.priceFrom = d.options.some((o) => o.values.some((v) => v.available && v.priceDelta > 0));

    const first = d.images[0];
    const item: CatalogItem | null = r.item && {
      ...r.item,
      title: d.title, code: d.code, category: d.department, group: d.group, fitment: d.fitment, availability: d.availability, installation: d.installation !== null, priceFrom: d.priceFrom, tier: tierFor(price),
      sub: d.group === r.item.group && d.department === r.item.category ? r.item.sub : (DEPARTMENT_BY_SLUG[d.department].groups.find((g) => g.slug === d.group)?.subs[0] ?? d.groupName),
      image: !first ? { kind: "none" } : first.kind === "media" ? { kind: "media", key: first.key, alt: first.alt } : { ...first },
      // Search keeps the old words and learns the new ones.
      keywords: [...new Set(`${r.item.keywords} ${d.title} ${d.code ?? ""}`.toLowerCase().split(/\s+/))].join(" ").slice(0, 2000),
    };
    await q("UPDATE catalog_products SET item = $2, detail = $3, price = $4, mrp = $5, stock = $6, status = $7, sale = $8, vendor_id = $9, updated_at = now(), updated_by = $10 WHERE slug = $1", [
      slug, item && JSON.stringify(item), JSON.stringify(d), price, mrp, e.stock === undefined ? r.stock : e.stock, e.status ?? r.status, sale, vendor.id, vendor.email,
    ]);
    await audit(
      { type: "vendor", id: vendor.id },
      "catalog.update",
      { vendorId: vendor.id, ip, detail: { slug, changed: Object.keys(e).filter((k) => k !== "stockWas"), before: { price: r.price, mrp: r.mrp, stock: r.stock, status: r.status, sale: r.sale } } },
      q,
    );
  });
  invalidateCatalog();
  return (await houseProduct(slug))!;
}

/* ----------------------------------------------------------------- orders */

export type HouseOrder = {
  id: string;
  number: string;
  status: "placed" | "confirmed" | "completed" | "cancelled";
  createdAt: string;
  customer: { name: string; phone: string; address: string; notes: string | null };
  items: { title: string; variant: string | null; qty: number; total: number; install: boolean }[];
  /** Riderzpro's own items; other sellers' parts are theirs. */
  subtotal: number;
  payment: string;
  /** The money came online, so a cancelled or returned order's has to be sent back. */
  paidOnline: boolean;
  /** Paid by UPI: the screenshot the team approved, and the transaction ID if the customer gave one. */
  upi: { imageUrl: string; reference: string | null } | null;
  /** Where Riderzpro's part is: new, accepted (to ship), shipped, delivered, returned or cancelled. */
  step: ReturnType<typeof ownPartStatus>;
  own: OwnPart;
  /** Sellers' parts in the same order that are still open: it can't be completed or cancelled before them. */
  openParts: number;
  /** Its bill can be opened: from confirmation on, also one cancelled after that. */
  billed: boolean;
  /** The customer has reviewed it, so there is nothing left to ask. */
  reviewed: boolean;
};

type OrderRow = {
  id: string; number: string; status: HouseOrder["status"]; created_at: Date; customer_name: string; customer_phone: string; address: string; city: string; state: string; pincode: string; notes: string | null;
  payment_method: string; payment_status: string; open_parts: number; billed: boolean; reviewed: boolean; upi_proof: UpiProofRow;
} & OwnPartRow;

/** Orders with something of Riderzpro's in them, newest first. Ones still waiting for their online payment are left out. */
export async function houseOrders(limit = 200, only?: string): Promise<HouseOrder[]> {
  const rows = await sql<OrderRow>(
    `SELECT o.id, o.number, o.status, o.created_at, o.customer_name, o.customer_phone, o.address, o.city, o.state, o.pincode, o.notes, o.payment_method, o.payment_status, ${OWN_PART_COLS}, ${UPI_PROOF_SQL} AS upi_proof,
            (SELECT count(*)::int FROM vendor_orders v WHERE v.order_id = o.id AND v.status NOT IN ('delivered','cancelled','returned')) AS open_parts,
            (o.status IN ('confirmed','completed') OR o.receipt_at IS NOT NULL OR EXISTS (SELECT 1 FROM customer_invoices c WHERE c.order_id = o.id)) AS billed,
            EXISTS (SELECT 1 FROM reviews r WHERE r.order_id = o.id) AS reviewed
       FROM orders o
      WHERE EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.product_kind = 'house') AND NOT ${AWAITING_PAYMENT_SQL} AND ($1::text IS NULL OR o.id = $1)
      ORDER BY o.created_at DESC LIMIT ${Math.min(500, limit)}`,
    [only ?? null],
  );
  if (!rows.length) return [];
  const items = await sql<{ order_id: string; title: string; variant: string | null; qty: number; line_total: number; install_price: number }>(
    "SELECT order_id, title, variant, qty, line_total, install_price FROM order_items WHERE order_id = ANY($1) AND product_kind = 'house' ORDER BY id",
    [rows.map((r) => r.id)],
  );
  return rows.map((r) => {
    const mine = items.filter((i) => i.order_id === r.id);
    return {
      id: r.id, number: r.number, status: r.status, createdAt: new Date(r.created_at).toISOString(),
      customer: { name: r.customer_name, phone: r.customer_phone, address: `${r.address}, ${r.city}, ${r.state} ${r.pincode}`, notes: r.notes },
      items: mine.map((i) => ({ title: i.title, variant: i.variant, qty: i.qty, total: i.line_total, install: i.install_price > 0 })),
      subtotal: mine.reduce((n, i) => n + i.line_total, 0),
      payment: r.payment_method === "cod" ? (r.payment_status === "paid" ? "Cash collected" : "Cash on delivery") : r.payment_status === "paid" ? (r.upi_proof ? "Paid by UPI" : "Paid online") : r.payment_status.replace("_", " "),
      paidOnline: r.payment_method === "online" && r.payment_status === "paid",
      upi: upiPaid(r.upi_proof),
      step: ownPartStatus(r.status, { shippedAt: r.house_shipped_at, deliveredAt: r.house_delivered_at, returnedAt: r.house_returned_at }),
      own: toOwnPart(r),
      openParts: r.open_parts,
      billed: r.billed,
      reviewed: r.reviewed,
    };
  });
}

/** Moves an order of Riderzpro's, under the same rules as Admin → Orders. Answers with the order as it is now. */
export async function moveHouseOrder(vendor: VendorSelf, orderId: string, m: OwnPartMove | { to: "confirmed" | "completed" | "cancelled" }): Promise<HouseOrder> {
  const own = await sqlOne("SELECT 1 FROM order_items WHERE order_id = $1 AND product_kind = 'house'", [orderId]);
  if (!own) throw new ApiError(404, "not_found", "Order not found.");
  if (m.to === "shipped" || m.to === "delivered" || m.to === "returned") await moveOwnPart(vendor.email, orderId, m);
  else await adminChangeOrderStatus(vendor.email, orderId, m.to);
  return (await houseOrders(1, orderId))[0];
}

export async function houseOverview() {
  const [products, orders] = await Promise.all([houseProducts(), houseOrders(500)]);
  const month = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const count = (s: HouseState) => products.filter((p) => p.state === s).length;
  return {
    products: { all: products.length, selling: count("selling"), soon: count("soon"), out: count("out"), noPrice: count("no_price"), hidden: count("hidden"), low: products.filter((p) => p.state === "selling" && p.stock !== null && p.stock <= 3).length },
    orders: {
      fresh: orders.filter((o) => o.status === "placed").length,
      open: orders.filter((o) => o.step === "accepted").length,
      sold30: orders.filter((o) => o.step === "delivered" && Date.parse(o.createdAt) >= month).reduce((n, o) => n + o.subtotal, 0),
      recent: orders.slice(0, 5),
    },
  };
}
