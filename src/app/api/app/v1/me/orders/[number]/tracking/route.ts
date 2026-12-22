import type { Tracking } from "@contract";
import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { orderNumber } from "@/lib/server/app/orders";
import { ApiError, rateLimit } from "@/lib/server/http";
import { customerTracking } from "@/lib/server/tracking";

export const dynamic = "force-dynamic";

/** GET → { tracking }: the rider on the way, asked every 10 s while `live`. */
export const GET = appRoute<{ params: Promise<{ number: string }> }>(async (req, { params }) => {
  const me = await requireAppCustomer(req);
  const number = orderNumber((await params).number);
  await rateLimit(`track:${me.id}`, 40, 60);
  const tracking: Tracking | null = await customerTracking(me.id, number);
  if (!tracking) throw new ApiError(404, "not_found", "Order not found.");
  return appOk({ tracking });
});
