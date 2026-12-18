import { guardMutation, ok, route } from "@/lib/server/http";
import { CAN_RUN_SHOP, requireVendor } from "@/lib/server/session";
import { archiveProduct } from "@/lib/server/vendor-catalogue";

export const dynamic = "force-dynamic";

/** POST → { product } — live, draft, rejected or changes-requested → archived. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  guardMutation(req);
  const vendor = await requireVendor(CAN_RUN_SHOP);
  return ok({ product: await archiveProduct(vendor.id, (await params).id) });
});
