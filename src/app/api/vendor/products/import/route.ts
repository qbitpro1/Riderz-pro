import { ApiError, guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";
import { CAN_RUN_SHOP, CAN_SELL, requireVendor } from "@/lib/server/session";
import { importCatalogue, importRequestSchema } from "@/lib/server/vendor-import";

export const dynamic = "force-dynamic";
// Photos named by link are downloaded one by one; a large catalogue takes a while.
export const maxDuration = 300;

/**
 * POST { products: [...], submit?: boolean } → { results, summary }
 * Creates every product under the signed-in seller (see src/lib/server/vendor-import.ts). Until the
 * store is approved for the website nothing is sent for review: products are saved for the shop screen.
 */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  const vendor = await requireVendor(CAN_RUN_SHOP);
  if (vendor.house) throw new ApiError(409, "house", "Riderzpro's products are imported on its own Bulk import page.");
  // A sheet goes in parts of 50 products, or 8 when rows carry photo links (chunkRows): 500 rows are at most 63 requests.
  await rateLimit(`product-import:${vendor.id}`, 240, 60 * 60);
  const body = await readJson(req, importRequestSchema, 2 * 1024 * 1024);
  if (!vendor.slug) throw new ApiError(409, "no_store", "Set your store name before adding products.");
  const { results } = await importCatalogue({ id: vendor.id, storeName: vendor.storeName }, body.products, body.submit && CAN_SELL.includes(vendor.status));
  const count = (o: string) => results.filter((r) => r.outcome === o).length;
  return ok({ results, summary: { submitted: count("submitted"), draft: count("draft"), failed: count("failed") } }, 201);
});
