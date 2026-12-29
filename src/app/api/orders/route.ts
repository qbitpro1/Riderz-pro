import { clientIp, guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";
import { currentCustomer } from "@/lib/server/customers";
import { giveUpKey, placeOrderOnce, requestKey } from "@/lib/server/order-once";
import { newToken } from "@/lib/server/security";
import { placeOrderSchema } from "@/components/cart/orderSchema";

export const dynamic = "force-dynamic";

/**
 * Checkout capture. The browser sends who/where and which products and how many;
 * every price, the shipping and the total are worked out here. A signed-in customer's
 * order joins their account (from the session).
 *
 *   Online payment (Razorpay) or cash on delivery (src/lib/server/cod.ts).
 *   For online payment the Razorpay order is created here for the server's total, in paise; the browser only
 *   opens Checkout with it. Unpaid orders are released after a while (holdMinutes).
 *
 * With `Idempotency-Key`, sending the same press again never makes a second order (order-once.ts): it
 * answers with the first one, 200 instead of 201. A page opened before keys existed sends none.
 */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  const ip = clientIp(req);
  await rateLimit(`order-try:${ip}`, 120, 10 * 60);
  const key = req.headers.has("idempotency-key") ? requestKey(req) : newToken();
  const input = await readJson(req, placeOrderSchema, 32 * 1024);
  const me = await currentCustomer();
  const placed = await placeOrderOnce(me?.id ?? null, key, input, `order:${ip}`);
  return ok(placed, placed.repeated ? 200 : 201);
});

/**
 * DELETE with `Idempotency-Key` → { order: { number, total, status, paid, cod } | null }: the shopper won't
 * pay online for that press after all. An unpaid order is cancelled and its stock and coupon freed; one
 * that was paid, or is cash, stands. So does one to be paid by UPI, unless ?upi=1 says the shopper was told
 * that ordering again cancels it.
 */
export const DELETE = route(async (req: Request) => {
  guardMutation(req);
  await rateLimit(`order-try:${clientIp(req)}`, 120, 10 * 60);
  const me = await currentCustomer();
  return ok({ order: await giveUpKey(me?.id ?? null, requestKey(req), new URL(req.url).searchParams.get("upi") === "1") });
});
