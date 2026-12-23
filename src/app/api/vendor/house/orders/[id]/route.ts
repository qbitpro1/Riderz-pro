import { ownPartMoveSchema } from "@/lib/orders/own-part";
import { moveHouseOrder, requireHouse } from "@/lib/server/house-store";
import { guardMutation, ok, readJson, route } from "@/lib/server/http";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const whole = <T extends string>(to: T) => z.object({ to: z.literal(to) });
const schema = z.discriminatedUnion("to", [...ownPartMoveSchema.options, whole("confirmed"), whole("completed"), whole("cancelled")]);

/**
 * POST { to } → { order }: moves an order that has Riderzpro's own products in it. "shipped", "delivered" and
 * "returned" are its own part's steps (own-part.ts); the rest are the whole order's.
 */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  guardMutation(req);
  const me = await requireHouse();
  return ok({ order: await moveHouseOrder(me, (await params).id, await readJson(req, schema, 4 * 1024)) });
});
