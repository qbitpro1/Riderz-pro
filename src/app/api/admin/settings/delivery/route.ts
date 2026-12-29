import { DELIVERY_FEE_MAX, FREE_OVER_MAX } from "@/lib/store/shipping";
import { requireAdmin } from "@/lib/server/admin-auth";
import { ApiError, clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { setDelivery } from "@/lib/server/site-settings";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const rupees = (min: number, max: number, message: string) => z.number(message).int(message).min(min, message).max(max, message);
const schema = z.object({
  freeOver: rupees(0, FREE_OVER_MAX, "Enter a whole amount from 0 to 10,00,000. 0 makes delivery free on every order"),
  fee: rupees(1, DELIVERY_FEE_MAX, "Enter a whole amount from 1 to 5,000"),
});

/** PUT { freeOver, fee } → from which amount delivery is free (0: always) and what it costs below that. Owner only; audit-logged. */
export const PUT = route(async (req: Request) => {
  guardMutation(req);
  const me = await requireAdmin("coupons");
  if (me.role !== "owner") throw new ApiError(403, "not_allowed", "Only the owner can change the delivery charge.");
  const rule = await readJson(req, schema, 1024);
  await setDelivery(rule, me, clientIp(req));
  return ok(rule);
});
