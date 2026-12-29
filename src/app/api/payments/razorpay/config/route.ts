import { ok, route } from "@/lib/server/http";
import { onlinePaymentsEnabled } from "@/lib/server/payments";
import { paysUpi } from "@/lib/payments/ways";
import { codEnabled, codMaxTotal } from "@/lib/server/cod";

export const dynamic = "force-dynamic";

/** Whether the cart can offer UPI (our QR code), "Pay online" and cash on delivery. Never returns a key or secret. */
export const GET = route(async () => ok({ enabled: onlinePaymentsEnabled(), upi: paysUpi(), cod: codEnabled(), codMax: codMaxTotal() }));
