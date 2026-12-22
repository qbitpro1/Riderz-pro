import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { listCustomerOrders } from "@/lib/server/customers";

export const dynamic = "force-dynamic";

/** GET → { orders }, newest first, from the app and the website. */
export const GET = appRoute(async (req) => appOk({ orders: await listCustomerOrders((await requireAppCustomer(req)).id) }));
