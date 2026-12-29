import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { appInvoice, orderNumber } from "@/lib/server/app/orders";

export const dynamic = "force-dynamic";

/** GET → { state: "issued", invoice } | { state: "pending" | "none", receipt? }, each with bills?. Nothing before delivery. */
export const GET = appRoute<{ params: Promise<{ number: string }> }>(async (req, { params }) => {
  const me = await requireAppCustomer(req);
  return appOk(await appInvoice(me.id, orderNumber((await params).number)));
});
