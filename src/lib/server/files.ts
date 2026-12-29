import "server-only";

import { sql, sqlOne } from "@/lib/db/client";
import { ApiError } from "./http";
import { newId } from "./security";

/**
 * UPLOADED FILES
 *
 * KYC documents, store logos/banners and product photos, stored in the
 * database (bytea) so there is no second service to run. The type is decided
 * from the file's first bytes, never from its name or the browser's claim.
 *
 * Who may read a file (enforced in the two download routes):
 *   documents (doc_*)               the owning vendor, and admins via /api/admin/files/[id]
 *   logo, banner, product_image     anyone, once the owning vendor is approved;
 *                                   before that only the owner and admins
 */

export type FileKind =
  | "doc_pan"
  | "doc_gst"
  | "doc_cheque"
  | "doc_trade_license"
  | "doc_brand_auth"
  /** A document a frozen seller sends with a reply to the admin (src/lib/server/vendor-hold.ts). */
  | "doc_hold_reply"
  | "logo"
  | "banner"
  | "product_image"
  /** Riderzpro's own car listings and build showcase, uploaded by the team (no vendor). */
  | "car_photo"
  | "build_photo"
  /** A photo of a product in Riderzpro's own catalogue, uploaded by the team (no vendor). Always public. */
  | "catalog_photo"
  /** A customer's screenshot of a UPI payment (upi.ts). Never public: only /api/payment-proofs/[id] serves it. */
  | "payment_proof";

export const FILE_KINDS: FileKind[] = [
  "doc_pan",
  "doc_gst",
  "doc_cheque",
  "doc_trade_license",
  "doc_brand_auth",
  "doc_hold_reply",
  "logo",
  "banner",
  "product_image",
  "car_photo",
  "build_photo",
  "catalog_photo",
  "payment_proof",
];

export const isDocument = (kind: FileKind) => kind.startsWith("doc_");

const MB = 1024 * 1024;
const LIMITS: Record<"document" | "image", { bytes: number; types: string[] }> = {
  document: { bytes: 5 * MB, types: ["application/pdf", "image/jpeg", "image/png", "image/webp"] },
  image: { bytes: 15 * MB, types: ["image/jpeg", "image/png", "image/webp"] },
};

/**
 * Per-vendor caps, so one account cannot fill the database. Product photos are stored shrunk (about
 * 100-250 KB), and a catalogue of 500 products with several photos each has to fit.
 */
const MAX_PHOTOS_PER_VENDOR = 6000;
const MAX_OTHER_FILES_PER_VENDOR = 600;

function sniff(b: Uint8Array): string | null {
  if (b.length >= 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "application/pdf";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  )
    return "image/webp";
  return null;
}

/** A photo the team uploads for a car listing or a build (no vendor). Public once its car or build is live. */
export async function saveAdminPhoto(kind: "car_photo" | "build_photo", file: File): Promise<{ id: string; mime: string; size: number }> {
  return saveFile(null, kind, file);
}

/**
 * A photo ready to store: turned upright, at most 1600 px on the long side, WebP. Phone photos and
 * marketplace PNGs of several MB come out at about 100-250 KB, so pages load fast and the database
 * stays small.
 */
async function shrink(input: Uint8Array): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  try {
    return await sharp(input).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch {
    throw new ApiError(415, "file_type", "That image could not be read. Upload a JPG, PNG or WebP image.");
  }
}

/**
 * A product photo for Riderzpro's own catalogue. Marketplace photos are large (an Amazon-ready PNG
 * is often 1-3 MB), so it is shrunk to at most 1600 px on the long side and stored as WebP (about
 * 100-250 KB): 200 listings with six photos each stay well under half a gigabyte.
 */
export async function saveCatalogPhoto(file: File | Uint8Array): Promise<{ id: string; mime: string; size: number }> {
  const input = file instanceof Uint8Array ? file : new Uint8Array(await file.arrayBuffer());
  if (input.length === 0) throw new ApiError(400, "empty_file", "That file is empty.");
  if (input.length > 25 * MB) throw new ApiError(413, "file_too_large", "Photos must be under 25 MB.");
  const kind = sniff(input);
  if (!kind || !LIMITS.image.types.includes(kind)) throw new ApiError(415, "file_type", "Upload a JPG, PNG or WebP image.");
  const out = await shrink(input);
  const id = newId("fil");
  await sql("INSERT INTO files (id, vendor_id, kind, mime, size_bytes, data) VALUES ($1, NULL, 'catalog_photo', 'image/webp', $2, $3)", [id, out.length, out]);
  return { id, mime: "image/webp", size: out.length };
}

export async function saveFile(vendorId: string | null, kind: FileKind, file: File): Promise<{ id: string; mime: string; size: number }> {
  const limit = LIMITS[isDocument(kind) ? "document" : "image"];
  if (file.size === 0) throw new ApiError(400, "empty_file", "That file is empty.");
  if (file.size > limit.bytes) {
    throw new ApiError(413, "file_too_large", `Files must be under ${limit.bytes / MB} MB.`);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniff(bytes);
  if (!mime || !limit.types.includes(mime)) {
    throw new ApiError(
      415,
      "file_type",
      isDocument(kind) ? "Upload a PDF, JPG, PNG or WebP file." : "Upload a JPG, PNG or WebP image.",
    );
  }
  const photo = kind === "product_image";
  const count = vendorId ? await sqlOne<{ n: string }>(`SELECT count(*) AS n FROM files WHERE vendor_id = $1 AND kind ${photo ? "=" : "<>"} 'product_image'`, [vendorId]) : null;
  if (Number(count?.n ?? 0) >= (photo ? MAX_PHOTOS_PER_VENDOR : MAX_OTHER_FILES_PER_VENDOR)) {
    throw new ApiError(429, "too_many_files", "You have reached the upload limit. Contact seller support to raise it.");
  }
  // Documents are kept exactly as sent; photos are shrunk.
  if (!isDocument(kind)) {
    const out = await shrink(bytes);
    const photoId = newId("fil");
    await sql("INSERT INTO files (id, vendor_id, kind, mime, size_bytes, data) VALUES ($1, $2, $3, 'image/webp', $4, $5)", [photoId, vendorId, kind, out.length, out]);
    return { id: photoId, mime: "image/webp", size: out.length };
  }
  const id = newId("fil");
  await sql("INSERT INTO files (id, vendor_id, kind, mime, size_bytes, data) VALUES ($1, $2, $3, $4, $5, $6)", [
    id,
    vendorId,
    kind,
    mime,
    bytes.length,
    Buffer.from(bytes),
  ]);
  return { id, mime, size: bytes.length };
}

/** A file nothing points at any more (its upload was refused at the last moment). */
export async function dropFile(id: string): Promise<void> {
  await sql("DELETE FROM files WHERE id = $1", [id]);
}

/** What decides who may read a file; its bytes are read by fileResponse, once that is settled. */
export type StoredFile = { id: string; vendor_id: string | null; kind: FileKind; mime: string; vendor_status: string | null };

export async function loadFile(id: string): Promise<StoredFile | null> {
  if (!/^fil_[A-Za-z0-9_-]{10,40}$/.test(id)) return null;
  return sqlOne<StoredFile>(
    `SELECT f.id, f.vendor_id, f.kind, f.mime, v.status AS vendor_status
     FROM files f LEFT JOIN vendors v ON v.id = f.vendor_id WHERE f.id = $1`,
    [id],
  );
}

/** Verify that every id belongs to this vendor and is of an allowed kind. */
export async function assertOwnFiles(vendorId: string, ids: string[], kinds: FileKind[]): Promise<void> {
  if (ids.length === 0) return;
  const rows = await sql<{ id: string }>(
    "SELECT id FROM files WHERE vendor_id = $1 AND id = ANY($2::text[]) AND kind = ANY($3::text[])",
    [vendorId, ids, kinds],
  );
  if (rows.length !== new Set(ids).size) throw new ApiError(400, "bad_file", "One of the files could not be found. Upload it again.");
}

/**
 * The file itself. An id's bytes never change, so a browser (and the image resizer) may keep a public
 * photo for a month, and one that asks again with the ETag gets a short 304 without the photo being read.
 */
export async function fileResponse(req: Request, f: StoredFile, cache: "public" | "private"): Promise<Response> {
  const etag = `"${f.id}"`;
  const caching: Record<string, string> = cache === "public" ? { "Cache-Control": "public, max-age=2592000, immutable", ETag: etag } : { "Cache-Control": "private, no-store" };
  if (cache === "public" && (req.headers.get("if-none-match") ?? "").includes(etag)) return new Response(null, { status: 304, headers: caching });
  const data = (await sqlOne<{ data: Buffer }>("SELECT data FROM files WHERE id = $1", [f.id]))?.data;
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": f.mime,
      "Content-Length": String(data.length),
      "X-Content-Type-Options": "nosniff",
      // Documents open inline but can never run script.
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      ...caching,
    },
  });
}
