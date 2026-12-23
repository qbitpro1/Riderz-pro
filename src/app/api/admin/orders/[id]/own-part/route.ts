import { ownPartMoveSchema } from "@/lib/orders/own-part";
import { requireAdmin } from "@/lib/server/admin-auth";
import { guardMutation, ok, readJson, route } from "@/lib/server/http";
import { moveOwnPart } from "@/lib/server/orders";

export const dynamic = "force-dynamic";

/** [id] is an order id. POST { to: "shipped", courier?, trackingNumber?, trackingUrl? } | { to: "delivered" } | { to: "returned", reason } for Riderzpro's own items. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  guardMutation(req);
  const me = await requireAdmin("orders");
  await moveOwnPart(me.email, (await params).id, await readJson(req, ownPartMoveSchema, 4 * 1024));
  return ok();
});
