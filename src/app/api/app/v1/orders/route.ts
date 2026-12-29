import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { appOrderSchema } from "@/lib/server/app/orders";
import { giveUpKey, orderForKey, placeOrderOnce, requestKey } from "@/lib/server/order-once";
import { rateLimit, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** GET with `Idempotency-Key` → { order: { number, total, status, paid } | null }: did that press place an order? */
export const GET = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  await rateLimit(`order-try:${me.id}`, 60, 10 * 60);
  return appOk({ order: await orderForKey(me.id, requestKey(req)) });
});

/**
 * POST with `Idempotency-Key` → { order, payment, paid, repeated }. Always signed in. The body is the
 * website's order, with the total the app showed. Sending it again with the same key never makes a second
 * order: it answers with the first one (200 instead of 201).
 */
export const POST = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  await rateLimit(`order-try:${me.id}`, 60, 10 * 60);
  const key = requestKey(req);
  const placed = await placeOrderOnce(me.id, key, await readJson(req, appOrderSchema, 32 * 1024), `order-customer:${me.id}`);
  return appOk(placed, placed.repeated ? 200 : 201);
});

/**
 * DELETE with `Idempotency-Key` → { order } as GET gives it: the shopper won't pay online for that press
 * after all. An unpaid order is cancelled and its stock freed; one that was paid, or is cash, stands. So does
 * one to be paid by UPI, unless ?upi=1 says the shopper was told that ordering again cancels it.
 */
export const DELETE = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  await rateLimit(`order-try:${me.id}`, 60, 10 * 60);
  return appOk({ order: await giveUpKey(me.id, requestKey(req), new URL(req.url).searchParams.get("upi") === "1") });
});
