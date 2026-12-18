import { ApiError, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { CAN_RUN_SHOP, CAN_SEE_DASHBOARD, CAN_SELL, requireVendor } from "@/lib/server/session";
import { deleteProduct, getProduct, updateProduct, updateProductSchema } from "@/lib/server/vendor-catalogue";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** GET → { product } */
export const GET = route(async (_req: Request, { params }: Ctx) => {
  const vendor = await requireVendor(CAN_SEE_DASHBOARD);
  const product = await getProduct(vendor.id, (await params).id);
  if (!product) throw new ApiError(404, "not_found", "Product not found.");
  return ok({ product });
});

/** PATCH { content?, commercial?, submit? } → { product }. `submit` (website review) counts once the store is approved. */
export const PATCH = route(async (req: Request, { params }: Ctx) => {
  guardMutation(req);
  const vendor = await requireVendor(CAN_RUN_SHOP);
  const body = await readJson(req, updateProductSchema, 256 * 1024);
  return ok({ product: await updateProduct(vendor.id, (await params).id, { ...body, submit: body.submit && CAN_SELL.includes(vendor.status) }) });
});

/** DELETE → { deleted: true } — any of the seller's own products, for good. */
export const DELETE = route(async (req: Request, { params }: Ctx) => {
  guardMutation(req);
  const vendor = await requireVendor(CAN_RUN_SHOP);
  await deleteProduct(vendor.id, (await params).id);
  return ok({ deleted: true });
});
