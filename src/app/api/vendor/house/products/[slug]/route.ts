import { houseEditSchema, houseProduct, requireHouse, updateHouseProduct } from "@/lib/server/house-store";
import { ApiError, clientIp, guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

/** GET → { product } with everything that can be edited. */
export const GET = route(async (_req: Request, { params }: Ctx) => {
  await requireHouse();
  const product = await houseProduct((await params).slug);
  if (!product) throw new ApiError(404, "not_found", "Product not found.");
  return ok({ product });
});

/** PATCH with only what changes → { product }. Live at once. */
export const PATCH = route(async (req: Request, { params }: Ctx) => {
  guardMutation(req);
  const me = await requireHouse();
  await rateLimit(`house-edit:${me.id}`, 2000, 60 * 60);
  return ok({ product: await updateHouseProduct(me, (await params).slug, await readJson(req, houseEditSchema, 256 * 1024), clientIp(req)) });
});
