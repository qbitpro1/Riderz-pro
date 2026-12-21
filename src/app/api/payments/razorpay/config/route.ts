import { ok, route } from "@/lib/server/http";
import { onlinePaymentsEnabled } from "@/lib/server/payments";
import { codEnabled, codMaxTotal } from "@/lib/server/cod";

export const dynamic = "force-dynamic";

/** Whether the cart can offer "Pay online" and cash on delivery. Never returns a key or secret. */
export const GET = route(async () => ok({ enabled: onlinePaymentsEnabled(), cod: codEnabled(), codMax: codMaxTotal() }));
