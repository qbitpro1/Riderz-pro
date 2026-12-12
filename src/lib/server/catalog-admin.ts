import "server-only";

import { z } from "@/lib/zod";
import { sql } from "@/lib/db/client";
import { tierFor, type CatalogItem } from "@/lib/catalog";
import { DEPARTMENTS, DEPARTMENT_BY_SLUG, type DepartmentSlug } from "@/lib/data/taxonomy";
import { directImageUrl, slugify, HOUSE_BRAND_NAME, MAX_PHOTOS, type ListingInput } from "@/lib/catalog/listing-import";
import { productHref, type ProductDetail } from "@/lib/store/types";
import { invalidateCatalog } from "./catalog";
import { saveCatalogPhoto } from "./files";
import { readXlsx, XlsxError } from "./xlsx";
import { ApiError } from "./http";
import { audit } from "./vendors";

/**
 * ADDING PRODUCTS TO RIDERZPRO'S OWN CATALOGUE
 *
 * Admin → Products → Add product, and Bulk import (a listing sheet plus a photos folder). Both save
 * through `saveListing`, keyed by SKU: a SKU already in the catalogue is updated (title, text, price,
 * MRP, stock, family; photos only when new ones come), a new SKU is added and is live at once.
 */

const text = (max: number) => z.string().trim().max(max);
const money = z.number().int().min(0).max(10_000_000).nullable();

export const listingSchema = z
  .object({
    sku: z.string().trim().min(1, "Enter a SKU").max(64).regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, "Letters, digits, - . _ / only"),
    title: text(200).min(3, "Enter the product name"),
    department: z.enum(DEPARTMENTS.map((d) => d.slug) as [DepartmentSlug, ...DepartmentSlug[]], { message: "Choose a department" }),
    group: text(60).min(1),
    sub: text(80).min(1),
    price: money,
    mrp: money,
    stock: z.number().int().min(0).max(1_000_000).nullable(),
    summary: text(4000).nullable(),
    highlights: z.array(text(300).min(1)).max(8),
    specs: z.array(z.object({ label: text(60).min(1), value: text(200).min(1) })).max(20),
    fitment: z.array(text(60).min(1)).max(200),
    warranty: text(200).nullable(),
    keywords: text(1000),
    variant: z
      .object({
        family: text(90).min(1),
        familyName: text(120).min(1),
        car: text(80).nullable(),
        colour: text(60).nullable(),
      })
      .nullable(),
  })
  .refine((v) => v.price === null || v.mrp === null || v.price <= v.mrp, { path: ["price"], message: "The price can't be above the MRP" })
  .refine((v) => DEPARTMENTS.find((d) => d.slug === v.department)?.groups.some((g) => g.slug === v.group), { path: ["group"], message: "Choose a group" });

/** Uploaded photo ids (fil_…) of a product, in order. */
export const photoIdsSchema = z.array(z.string().regex(/^fil_[A-Za-z0-9_-]{10,40}$/)).max(MAX_PHOTOS);

const photoUrl = (id: string) => `/api/files/${id}`;

function records(slug: string, input: ListingInput, photoIds: string[]): { item: CatalogItem; detail: ProductDetail } {
  const dept = DEPARTMENT_BY_SLUG[input.department as DepartmentSlug];
  const group = dept.groups.find((g) => g.slug === input.group) ?? dept.groups[0];
  const images = photoIds.map((id) => ({ kind: "remote" as const, src: photoUrl(id), alt: input.title, fit: "contain" as const, tone: "light" as const }));
  const detail: ProductDetail = {
    slug,
    brand: "riderzpro",
    brandName: HOUSE_BRAND_NAME,
    title: input.title,
    code: input.sku,
    department: dept.slug,
    group: group.slug,
    groupName: group.name,
    price: input.price,
    mrp: input.mrp,
    priceFrom: false,
    availability: "in-stock",
    stock: input.stock,
    images,
    options: [],
    summary: input.summary,
    highlights: input.highlights,
    specs: input.specs,
    fitment: input.fitment,
    installation: null,
    warranty: input.warranty,
    delivery: "2–4 days across India",
    rating: null,
    reviews: null,
    bestseller: false,
    oe: false,
    source: null,
    indexable: true,
    variant: input.variant,
  };
  const item: CatalogItem = {
    id: `riderzpro:${slug}`,
    brand: "riderzpro",
    brandName: HOUSE_BRAND_NAME,
    slug,
    href: productHref(slug),
    hasOptions: false,
    title: input.title,
    code: input.sku,
    category: dept.slug,
    group: group.slug,
    oe: false,
    sub: input.sub,
    price: input.price,
    mrp: input.mrp,
    priceFrom: false,
    tier: tierFor(input.price),
    image: images[0] ?? { kind: "none" },
    rating: null,
    reviews: null,
    fitment: input.fitment,
    availability: "in-stock",
    buyable: input.price !== null,
    installation: false,
    bestseller: false,
    badges: [],
    keywords: [input.title, input.sku, input.sub, dept.name, input.keywords, input.variant?.car, input.variant?.colour].filter(Boolean).join(" ").toLowerCase(),
  };
  return { item, detail };
}

/** The catalogue row for a SKU of Riderzpro's own range, if there is one. */
export async function findBySku(sku: string): Promise<{ slug: string; detail: ProductDetail } | null> {
  const rows = await sql<{ slug: string; detail: ProductDetail }>(
    "SELECT slug, detail FROM catalog_products WHERE brand = 'riderzpro' AND lower(detail->>'code') = lower($1) LIMIT 1",
    [sku],
  );
  return rows[0] ?? null;
}

/** Which of these SKUs are already in the catalogue (lower-cased SKU → product slug). */
export async function existingSkus(skus: string[]): Promise<Map<string, string>> {
  if (skus.length === 0) return new Map();
  const rows = await sql<{ code: string; slug: string }>(
    "SELECT lower(detail->>'code') AS code, slug FROM catalog_products WHERE brand = 'riderzpro' AND lower(detail->>'code') = ANY($1::text[])",
    [skus.map((s) => s.toLowerCase())],
  );
  return new Map(rows.map((r) => [r.code, r.slug]));
}

async function freeSlug(title: string): Promise<string> {
  const base = slugify(/^riderzpro\b/i.test(title) ? title : `${HOUSE_BRAND_NAME} ${title}`) || "riderzpro-product";
  const taken = new Set((await sql<{ slug: string }>("SELECT slug FROM catalog_products WHERE slug = $1 OR slug LIKE $1 || '-%'", [base])).map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/**
 * Adds or updates one product of Riderzpro's own range by SKU. `photoIds` replace the photos when
 * given (an update with none keeps the photos it has). Returns the product's slug.
 */
export async function saveListing(
  input: ListingInput,
  photoIds: string[] | null,
  actor: string,
  ip: string,
): Promise<{ slug: string; created: boolean }> {
  const found = await findBySku(input.sku);
  if (found) {
    const { item, detail } = records(found.slug, input, photoIds ?? []);
    // No new photos: the product keeps the ones it has.
    if (!photoIds || photoIds.length === 0) {
      detail.images = found.detail.images;
      const first = found.detail.images[0];
      item.image = !first ? { kind: "none" } : first.kind === "media" ? { kind: "media", key: first.key, alt: first.alt } : { ...first };
    }
    await sql(
      `UPDATE catalog_products SET item = $2, detail = $3, price = $4, mrp = $5, stock = $6, status = 'live', updated_at = now(), updated_by = $7 WHERE slug = $1`,
      [found.slug, JSON.stringify(item), JSON.stringify(detail), input.price, input.mrp, input.stock, actor],
    );
    await audit({ type: "admin", id: actor }, "catalog.listing_update", { ip, detail: { slug: found.slug, sku: input.sku } });
    invalidateCatalog();
    return { slug: found.slug, created: false };
  }
  const slug = await freeSlug(input.title);
  const { item, detail } = records(slug, input, photoIds ?? []);
  await sql(
    `INSERT INTO catalog_products (slug, item_id, brand, status, item, detail, price, mrp, stock, sort, updated_by)
     VALUES ($1, $2, 'riderzpro', 'live', $3, $4, $5, $6, $7, (SELECT COALESCE(max(sort), 0) + 1 FROM catalog_products), $8)`,
    [slug, item.id, JSON.stringify(item), JSON.stringify(detail), input.price, input.mrp, input.stock, actor],
  );
  await audit({ type: "admin", id: actor }, "catalog.listing_create", { ip, detail: { slug, sku: input.sku } });
  invalidateCatalog();
  return { slug, created: true };
}

/* ------------------------------------------------------------- sheet */

/** Reads the first sheet of an .xlsx or .csv file: its header row and every row as header → text. */
export async function readSheet(file: File): Promise<{ headers: string[]; rows: Record<string, string>[] }> {
  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  if (name.endsWith(".csv") || name.endsWith(".tsv") || name.endsWith(".txt")) return fromTable(parseDelimited(buf.toString("utf8").replace(/^﻿/, "")));
  if (!name.endsWith(".xlsx")) throw new ApiError(415, "file_type", "Upload the sheet as .xlsx or .csv (in Google Sheets: File → Download).");
  let sheets: { name: string; rows: string[][] }[];
  try {
    sheets = readXlsx(buf);
  } catch (e) {
    throw new ApiError(400, "bad_sheet", e instanceof XlsxError ? `That .xlsx file could not be read: ${e.message}` : "That .xlsx file could not be read.");
  }
  // The first sheet that has a header row with at least two filled cells (templates often start with an instructions tab).
  for (const ws of sheets) {
    const start = ws.rows.findIndex((r) => r.filter((c) => c.trim()).length >= 2);
    if (start >= 0) return fromTable(ws.rows.slice(start));
  }
  throw new ApiError(400, "empty_sheet", "The sheet has no header row.");
}

function fromTable(table: string[][]): { headers: string[]; rows: Record<string, string>[] } {
  const [head = [], ...body] = table;
  const headers = head.map((h, i) => h.trim() || `Column ${i + 1}`);
  const rows = body.slice(0, 2000).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
  return { headers, rows };
}

/** A CSV (or tab-separated) text as rows of cells, quotes handled. */
function parseDelimited(src: string): string[][] {
  const delim = (src.split("\n")[0].match(/\t/g)?.length ?? 0) > (src.split("\n")[0].match(/,/g)?.length ?? 0) ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(cur);
      cur = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

/* ------------------------------------------------------------- photo links */

/** True for addresses that are not on the public internet (this server, its network, cloud metadata). */
function privateAddress(ip: string): boolean {
  const v = ip.toLowerCase().replace(/^::ffff:/, "");
  if (/^\d+\.\d+\.\d+\.\d+$/.test(v)) {
    const [a, b] = v.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
}

/** Refuses a link to anything but a public web address (checked again after every redirect). */
async function assertPublicUrl(u: URL, original: string): Promise<void> {
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new ApiError(400, "bad_url", `Not a web link: ${original}`);
  if (u.username || u.password || /(^|\.)(localhost|internal|local)$/i.test(u.hostname)) throw new ApiError(400, "bad_url", `That link is not public: ${original}`);
  const { lookup } = await import("node:dns/promises");
  let addrs: { address: string }[];
  try {
    addrs = await lookup(u.hostname.replace(/^\[|\]$/g, ""), { all: true });
  } catch {
    throw new ApiError(400, "bad_url", `Couldn't find the site in ${original}`);
  }
  if (addrs.length === 0 || addrs.some((a) => privateAddress(a.address))) throw new ApiError(400, "bad_url", `That link is not public: ${original}`);
}

/**
 * Downloads a photo named by URL in the sheet (any public image link, or a Google Drive file shared
 * as "Anyone with the link") and stores it like an uploaded one. Only http(s) to public addresses:
 * the host is resolved and checked before the request and again at every redirect, so a link can't
 * reach this server's own network or the cloud metadata service.
 */
export async function savePhotoFromUrl(url: string): Promise<string> {
  let u: URL;
  try {
    u = new URL(directImageUrl(url));
  } catch {
    throw new ApiError(400, "bad_url", `Not a link: ${url}`);
  }
  let res: Response | null = null;
  for (let hop = 0; hop <= 5; hop++) {
    await assertPublicUrl(u, url);
    try {
      res = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(20_000), headers: { "user-agent": "RiderzproCatalogImport/1.0" } });
    } catch {
      throw new ApiError(502, "photo_fetch", `Couldn't download ${url}`);
    }
    const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!next) break;
    u = new URL(next, u);
    res = null;
  }
  if (!res) throw new ApiError(502, "photo_fetch", `Too many redirects: ${url}`);
  if (!res.ok) throw new ApiError(502, "photo_fetch", `Couldn't download ${url} (${res.status}).`);
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > 25 * 1024 * 1024) throw new ApiError(413, "file_too_large", `Photo over 25 MB: ${url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > 25 * 1024 * 1024) throw new ApiError(413, "file_too_large", `Photo over 25 MB: ${url}`);
  try {
    return (await saveCatalogPhoto(bytes)).id;
  } catch (e) {
    if (e instanceof ApiError && e.code === "file_type") {
      throw new ApiError(415, "file_type", u.hostname.endsWith("google.com") || u.hostname.endsWith("googleusercontent.com") ? `Drive photo isn't shared as "Anyone with the link": ${url}` : `Not an image: ${url}`);
    }
    throw e;
  }
}
