import "server-only";

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { z } from "@/lib/zod";
import type { VendorProduct } from "@/lib/vendor/types";
import { directImageUrl } from "@/lib/catalog/listing-import";
import {
  IMPORT_MAX_PRODUCTS,
  draftReason,
  firstIssue,
  importContent,
  importItemSchema,
} from "@/lib/vendor/catalogue-import";
import { ApiError } from "./http";
import { saveFile } from "./files";
import { createProduct, type ContentPatch } from "./vendor-catalogue";

/**
 * CATALOGUE IMPORT (JSON)
 *
 * A seller uploads many products at once as JSON: `{ "products": [ … ] }` or just `[ … ]`.
 * Every product is created under the signed-in seller (the vendor id comes from the session,
 * never from the file), so on the website it shows as that seller's store. Each product is
 * handled on its own: one bad row is reported and the rest still go in.
 *
 * With `submit` (the default) complete products go to Riderzpro review, as when a product is
 * added by hand; an incomplete one (no photo, say) is kept as a draft and the report says what
 * is missing. Photos may be https links (downloaded and stored, see `fetchImage`) or ids of
 * photos the seller already uploaded.
 */

export { IMPORT_MAX_PRODUCTS };
const IMAGE_BYTES = 15 * 1024 * 1024;
const IMAGE_REDIRECTS = 4;
/** Photo links downloaded at the same time. */
const PHOTO_WORKERS = 6;
const IMAGE_TIMEOUT_MS = 12_000;

export const importRequestSchema = z.object({
  products: z.array(z.unknown()).min(1, "The file has no products").max(IMPORT_MAX_PRODUCTS, `At most ${IMPORT_MAX_PRODUCTS} products per upload`),
  submit: z.boolean().default(true),
});

export type ImportResult = {
  index: number;
  sku: string | null;
  title: string | null;
  outcome: "submitted" | "draft" | "failed";
  productId?: string;
  message?: string;
};

/* -------------------------------------------------------------- photos */

/** True for loopback, private, link-local, CGNAT, multicast and other non-public addresses. */
function nonPublicAddress(ip: string): boolean {
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  if (isIP(v4) === 4) {
    const [a, b] = v4.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  const x = ip.toLowerCase();
  return x === "::" || x === "::1" || /^f[cd]/.test(x) || /^fe[89ab]/.test(x) || x.startsWith("ff");
}

/** Refuses a link to anything but a public https address; checked again after every redirect. */
async function assertPublic(url: URL): Promise<void> {
  if (url.protocol !== "https:") throw new Error("photo links must start with https://");
  if (url.port && url.port !== "443") throw new Error("photo links can't use a custom port");
  if (url.username || url.password) throw new Error("photo links can't contain a login");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (!addresses.length) throw new Error(`can't find ${host}`);
  if (addresses.some(nonPublicAddress)) throw new Error("that address isn't allowed");
}

/**
 * Downloads one product photo for a seller (a public link, or a Google Drive file shared with "Anyone
 * with the link"). Only https on the standard port, only hosts that resolve to public addresses, at
 * most 15 MB, within 12 seconds, a few redirects each checked the same way: a seller's file must not
 * be able to make the server call internal services.
 */
async function fetchImage(raw: string): Promise<File> {
  let url: URL;
  try {
    url = new URL(directImageUrl(raw));
  } catch {
    throw new Error("not a valid link");
  }
  let res: Response | null = null;
  for (let hop = 0; hop <= IMAGE_REDIRECTS; hop++) {
    await assertPublic(url);
    res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS), headers: { accept: "image/*" } });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!next) break;
    await res.body?.cancel();
    url = new URL(next, url);
    res = null;
  }
  if (!res) throw new Error("the link redirects too many times");
  if (!res.ok || !res.body) throw new Error(`the link answered ${res.status}`);
  if ((res.headers.get("content-type") ?? "").startsWith("text/html")) throw new Error("the link opens a web page, not a photo (is it shared with anyone who has the link?)");
  if (Number(res.headers.get("content-length") ?? 0) > IMAGE_BYTES) throw new Error("the photo is over 15 MB");

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > IMAGE_BYTES) {
      await reader.cancel();
      throw new Error("the photo is over 15 MB");
    }
    chunks.push(value);
  }
  const name = url.pathname.split("/").pop() || "photo";
  return new File(chunks as BlobPart[], name.slice(0, 80));
}

const FILE_ID = /^fil_[A-Za-z0-9_-]{10,40}$/;

/* --------------------------------------------------------------- import */

const fieldsMessage = (err: ApiError) =>
  err.fields && Object.keys(err.fields).length
    ? Object.entries(err.fields)
        .map(([k, v]) => `${k}: ${v}`)
        .join("; ")
    : err.message;

export async function importCatalogue(
  vendor: { id: string; storeName: string | null },
  rows: unknown[],
  submit: boolean,
): Promise<{ results: ImportResult[]; created: VendorProduct[] }> {
  const results: ImportResult[] = [];
  const created: VendorProduct[] = [];
  const seenSkus = new Set<string>();
  const photoCache = new Map<string, Promise<string>>();

  const photoId = (src: string): Promise<string> => {
    if (FILE_ID.test(src)) return Promise.resolve(src);
    let p = photoCache.get(src);
    if (!p) {
      p = fetchImage(src).then(async (file) => (await saveFile(vendor.id, "product_image", file)).id);
      photoCache.set(src, p);
    }
    return p;
  };

  // Photo links are slow, so they are fetched together up front, a few at a time; each row below then
  // picks up its own photos (or the reason one failed).
  const links = [...new Set(rows.flatMap((row) => {
    const parsed = importItemSchema.safeParse(row);
    return parsed.success ? parsed.data.images.filter((src) => !FILE_ID.test(src)) : [];
  }))];
  let nextLink = 0;
  await Promise.all(
    Array.from({ length: Math.min(PHOTO_WORKERS, links.length) }, async () => {
      while (nextLink < links.length) await photoId(links[nextLink++]).catch(() => undefined);
    }),
  );

  for (const [index, row] of rows.entries()) {
    const raw = (row ?? {}) as Record<string, unknown>;
    const label = { sku: typeof raw.sku === "string" ? raw.sku : null, title: typeof raw.title === "string" ? raw.title : null };
    const parsed = importItemSchema.safeParse(row);
    if (!parsed.success) {
      results.push({ index, ...label, outcome: "failed", message: firstIssue(parsed.error, row) });
      continue;
    }
    const item = parsed.data;
    const skuKey = item.sku?.toLowerCase();
    if (skuKey && seenSkus.has(skuKey)) {
      results.push({ index, ...label, outcome: "failed", message: "This SKU appears earlier in the same file." });
      continue;
    }
    if (skuKey) seenSkus.add(skuKey);

    // Photos: keep the ones that could be stored and say which could not.
    const images: string[] = [];
    const photoProblems: string[] = [];
    for (const src of item.images) {
      try {
        images.push(await photoId(src));
      } catch (err) {
        const why = err instanceof ApiError ? err.message : err instanceof Error ? err.message : "could not be stored";
        photoProblems.push(`photo ${src.slice(0, 60)}: ${why}`);
      }
    }

    const built = importContent(item, vendor.storeName, images);
    const content: ContentPatch = built;
    const commercial = { sku: item.sku ?? "", mrp: item.mrp ?? item.price, price: item.price, stock: item.stock, lowStockAt: item.lowStockAt };

    // A complete product goes to review; an incomplete one is saved as a draft with the reason.
    const incomplete = draftReason(built);
    const sendForReview = submit && !incomplete;
    try {
      const product = await createProduct(vendor.id, { content, commercial, submit: sendForReview });
      created.push(product);
      const notes = [...photoProblems];
      if (submit && incomplete) notes.unshift(`saved as a draft: ${incomplete}`);
      if (product.stock === 0) notes.unshift("stock is 0, so it is not on your shop screen until you add stock");
      results.push({
        index,
        sku: product.sku,
        title: item.title,
        outcome: sendForReview ? "submitted" : "draft",
        productId: product.id,
        ...(notes.length ? { message: notes.join("; ") } : {}),
      });
    } catch (err) {
      const message = err instanceof ApiError ? fieldsMessage(err) : "Could not be saved. Please try again.";
      if (!(err instanceof ApiError)) console.error("[import]", err instanceof Error ? err.message : err);
      results.push({ index, sku: item.sku ?? null, title: item.title, outcome: "failed", message });
    }
  }
  return { results, created };
}
