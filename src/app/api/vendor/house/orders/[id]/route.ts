import { moveHouseOrder, requireHouse } from "@/lib/server/house-store";
import { guardMutation, ok, readJson, route } from "@/lib/server/http";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const schema = z.object({ to: z.enum(["confirmed", "completed", "cancelled"]) });

/** POST { to } → { status }: moves an order that has Riderzpro's own products in it. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  guardMutation(req);
  const me = await requireHouse();
  const { to } = await readJson(req, schema, 1024);
  await moveHouseOrder(me, (await params).id, to);
  return ok({ status: to });
});
