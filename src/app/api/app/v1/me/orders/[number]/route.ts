import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { appOrder, orderNumber } from "@/lib/server/app/orders";

export const dynamic = "force-dynamic";

/** GET → { order }. Another customer's number is "not found". */
export const GET = appRoute<{ params: Promise<{ number: string }> }>(async (req, { params }) => {
  const me = await requireAppCustomer(req);
  return appOk({ order: await appOrder(me.id, orderNumber((await params).number)) });
});
