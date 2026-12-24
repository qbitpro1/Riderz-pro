import { sql } from "@/lib/db/client";
import { ApiError, guardMutation, ok, rateLimit, readForm, route } from "@/lib/server/http";
import { CAN_RUN_SHOP, requireVendor } from "@/lib/server/session";
import { readSheet } from "@/lib/server/sheet";

export const dynamic = "force-dynamic";

/**
 * POST multipart { file: .xlsx | .csv } → { headers, rows, existingSkus }
 *
 * Reads a seller's product sheet for the upload preview: its header row, every row as header → text,
 * and which of the sheet's SKUs this seller already has. Saves nothing: the browser maps and checks
 * the rows (src/lib/vendor/catalogue-import.ts) and then sends them to ../route.ts.
 */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  if (Number(req.headers.get("content-length") ?? 0) > 5 * 1024 * 1024) throw new ApiError(413, "too_large", "The sheet must be under 5 MB.");
  const vendor = await requireVendor(CAN_RUN_SHOP);
  await rateLimit(`product-sheet:${vendor.id}`, 60, 60 * 60);
  const file = (await readForm(req)).get("file");
  if (!(file instanceof File)) throw new ApiError(400, "no_file", "Choose your product sheet.");
  const { headers, rows } = await readSheet(file);

  const skus = [...new Set(rows.flatMap((r) => Object.entries(r).filter(([h]) => /sku|code|part\s*n/i.test(h)).map(([, v]) => v.trim().toLowerCase())))].filter(Boolean);
  const existing = skus.length
    ? await sql<{ sku: string }>(`SELECT sku FROM vendor_products WHERE vendor_id = $1 AND lower(sku) = ANY($2::text[])`, [vendor.id, skus])
    : [];
  return ok({ headers, rows, existingSkus: existing.map((r) => r.sku) });
});
