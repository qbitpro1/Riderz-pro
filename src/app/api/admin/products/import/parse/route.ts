import { ApiError, guardMutation, ok, readForm, route } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/admin-auth";
import { existingSkus, readSheet } from "@/lib/server/catalog-admin";
import { mapSheet } from "@/lib/catalog/listing-import";

export const dynamic = "force-dynamic";

/**
 * POST multipart { file: .xlsx | .csv } → { headers, rows } a listing sheet read and mapped to products,
 * each with its errors and whether its SKU is new or already in the catalogue. Saves nothing. Catalogue role.
 */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  if (Number(req.headers.get("content-length") ?? 0) > 10 * 1024 * 1024) throw new ApiError(413, "too_large", "The sheet must be under 10 MB.");
  await requireAdmin("catalog");
  const file = (await readForm(req)).get("file");
  if (!(file instanceof File)) throw new ApiError(400, "no_file", "Choose the listing sheet.");
  const { headers, rows } = await readSheet(file);
  const mapped = mapSheet(rows, headers);
  const known = await existingSkus(mapped.map((r) => r.input.sku));
  return ok({
    headers,
    rows: mapped.map((r) => ({ ...r, existing: known.get(r.input.sku.toLowerCase()) ?? null })),
  });
});
