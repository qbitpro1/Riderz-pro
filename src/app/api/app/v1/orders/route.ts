import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { appOrderSchema, placeOrderOnce, requestKey } from "@/lib/server/app/orders";
import { rateLimit, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/**
 * POST with `Idempotency-Key` → { order, payment, paid, repeated }. Always signed in. The body is the
 * website's order, with the total the app showed. Sending it again with the same key never makes a second
 * order: it answers with the first one (200 instead of 201).
 */
export const POST = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  await rateLimit(`order-try:${me.id}`, 60, 10 * 60);
  const key = requestKey(req);
  const placed = await placeOrderOnce(me, key, await readJson(req, appOrderSchema, 32 * 1024));
  return appOk(placed, placed.repeated ? 200 : 201);
});
