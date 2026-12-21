import { guardMutation, ok, readJson, route } from "@/lib/server/http";
import { CAN_SELL, requireVendor } from "@/lib/server/session";
import { bulkSubmitSchema, submitProducts } from "@/lib/server/vendor-catalogue";

export const dynamic = "force-dynamic";

/**
 * POST { ids? } → { submitted, skipped }. Sends saved products for website review in one go; with no
 * ids, every draft, rejected and changes-requested product. Only for shops approved for the website.
 */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  const vendor = await requireVendor(CAN_SELL);
  const { ids } = await readJson(req, bulkSubmitSchema, 64 * 1024);
  return ok({ ...(await submitProducts(vendor.id, ids)) });
});
