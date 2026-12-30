import { requireAdmin } from "@/lib/server/admin-auth";
import { clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { deleteOrder } from "@/lib/server/order-delete";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const schema = z.object({ confirm: z.literal("DELETE") });

/** DELETE { confirm: "DELETE" }: the order is gone for good. Owner and manager; audit-logged. */
export const DELETE = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  guardMutation(req);
  const me = await requireAdmin("orders.delete");
  await readJson(req, schema, 1024);
  return ok({ deleted: await deleteOrder(me.email, (await params).id, clientIp(req)) });
});
