import "server-only";

import type { PlaceOrderInput } from "@/components/cart/orderSchema";
import { sql, sqlOne, transaction } from "@/lib/db/client";
import { invalidateCatalog } from "./catalog";
import { paysUpi } from "@/lib/payments/ways";
import { holdMinutes, type OnlinePaymentStart } from "@/lib/payments/types";
import { codEnabled } from "./cod";
import { housekeeping } from "./housekeeping";
import { ApiError, rateLimit } from "./http";
import { cancelUnpaidOnlineOrder, placeOrder, type Held } from "./orders";
import { CHECKOUT_TIMEOUT_SECONDS, giveUpUnpaidOrder, onlinePaymentsEnabled, releaseUnpaidOrdersSoon, startOnlinePayment } from "./payments";
import { razorpayKeys } from "./payments-razorpay";
import { sha256 } from "./security";
import { VENDOR_LINE_PREFIX } from "@/lib/vendor/types";

/**
 * ONE PRESS, ONE ORDER (website and buyer app)
 *
 * Each press of "Place order" has a key, sent as `Idempotency-Key`. Sending it again (the answer was lost,
 * the payment window was closed, the page was opened again) answers with the order that press placed.
 *
 * `customerId` is the signed-in customer, null for a guest. A key finds that customer's orders and guest
 * orders: it is random and never shown, so only the browser that placed a guest order can name it, also
 * after its shopper signs in. It never finds another customer's order.
 */
const MINE = "(o.customer_id = $1::text OR o.customer_id IS NULL) AND o.request_key = $2";

/** Paid by scanning our UPI code (upi.ts). It waits on its own page, for hours; the browser is done with it. */
const IS_UPI = "EXISTS (SELECT 1 FROM upi_payments u WHERE u.order_id = o.id)";

const KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;

export function requestKey(req: Request): string {
  const key = req.headers.get("idempotency-key") ?? "";
  if (!KEY_RE.test(key)) throw new ApiError(400, "bad_key", "Please update the Riderzpro app, or load this page again, and try again.");
  return key;
}

export type PlacedOnce = { order: { number: string; total: number }; payment: OnlinePaymentStart | null; paid: boolean; repeated: boolean; /** To be paid by scanning our UPI code, on the order's own page. */ upi?: true };
type Existing = { id: string; number: string; total: number; status: string; payment_method: string; payment_status: string; customer_id: string | null; request_hash: string | null; age_seconds: number; upi: boolean };

/** The order this key already placed, as the first answer gave it; null when there is none. */
async function alreadyPlaced(customerId: string | null, key: string, hash: string): Promise<PlacedOnce | null> {
  const o = await sqlOne<Existing>(
    `SELECT o.id, o.number, o.total, o.status, o.payment_method, o.payment_status, o.customer_id, o.request_hash, extract(epoch FROM now() - o.created_at)::int AS age_seconds, ${IS_UPI} AS upi
       FROM orders o WHERE ${MINE} ORDER BY o.customer_id NULLS LAST LIMIT 1`,
    [customerId, key],
  );
  if (!o) return null;
  if (o.request_hash !== hash) throw new ApiError(409, "key_reused", "Your cart changed since you pressed Place order. Please check it and try again.");
  // Placed as a guest, and the same press comes back signed in: the order joins the account.
  if (customerId && o.customer_id === null) {
    await sql("UPDATE orders SET customer_id = $1, updated_at = now() WHERE id = $2 AND customer_id IS NULL", [customerId, o.id]);
    o.customer_id = customerId;
  }
  const order = { number: o.number, total: o.total };
  if (o.upi) {
    if (o.status === "cancelled") throw new ApiError(409, "order_expired", "This order was cancelled. If you have paid for it, open it in My orders and send the screenshot. Otherwise place it again.");
    return { order, payment: null, paid: o.payment_status === "paid", repeated: true, upi: true };
  }
  if (o.payment_method !== "online") return { order, payment: null, paid: o.payment_status === "paid", repeated: true };
  if (o.payment_status !== "pending" && o.payment_status !== "failed") return { order, payment: null, paid: true, repeated: true };
  const left = holdMinutes(o.customer_id) * 60 - o.age_seconds;
  if (o.status === "cancelled" || left < 60) {
    throw new ApiError(409, "order_expired", "This order wasn't paid in time and was cancelled. Nothing was charged. Please place it again.");
  }
  const p = await sqlOne<{ razorpay_order_id: string; amount_paise: number }>(
    "SELECT razorpay_order_id, amount_paise FROM payments WHERE order_id = $1 AND status IN ('created','failed') ORDER BY created_at DESC LIMIT 1",
    [o.id],
  );
  const keys = razorpayKeys();
  // The first request is still talking to Razorpay.
  if (!p || !keys) throw new ApiError(409, "in_progress", "Your order is being placed. Please wait a moment.");
  return {
    order,
    payment: { keyId: keys.keyId, razorpayOrderId: p.razorpay_order_id, amountPaise: p.amount_paise, currency: "INR", timeoutSeconds: Math.min(CHECKOUT_TIMEOUT_SECONDS, left) },
    paid: false,
    repeated: true,
  };
}

export type KnownOrder = { number: string; total: number; status: string; paid: boolean; cod: boolean; upi?: true };

/** What became of a press of "Place order" whose answer never arrived. Places nothing. */
export async function orderForKey(customerId: string | null, key: string): Promise<KnownOrder | null> {
  const o = await sqlOne<{ number: string; total: number; status: string; payment_status: string; payment_method: string; upi: boolean }>(
    `SELECT o.number, o.total, o.status, o.payment_status, o.payment_method, ${IS_UPI} AS upi FROM orders o WHERE ${MINE} ORDER BY o.customer_id NULLS LAST LIMIT 1`,
    [customerId, key],
  );
  return o ? { number: o.number, total: o.total, status: o.status, paid: o.payment_status === "paid", cod: o.payment_method === "cod", ...(o.upi ? { upi: true as const } : {}) } : null;
}

const UNPAID_ONLINE = "o.payment_method = 'online' AND o.payment_status IN ('pending','failed') AND o.status = 'placed'";

/**
 * The shopper changed how they pay (or their cart) before paying: the order of that earlier press is
 * cancelled and its stock is free again, unless Razorpay says it was paid. A cash order, a paid one and one
 * paid by UPI (its customer may be paying it right now) stay as they are; with `upi` the shopper was told it is
 * cancelled, and it is unless a screenshot was ever sent for it. Answers with what the order is now; asking again gives the same answer.
 */
export async function giveUpKey(customerId: string | null, key: string, upi = false): Promise<KnownOrder | null> {
  const o = await sqlOne<{ id: string; number: string; age_seconds: number }>(
    `SELECT o.id, o.number, extract(epoch FROM now() - o.created_at)::int AS age_seconds FROM orders o WHERE ${MINE} AND ${UNPAID_ONLINE} AND NOT ${IS_UPI}`,
    [customerId, key],
  );
  if (o) await giveUpUnpaidOrder({ id: o.id, number: o.number, ageSeconds: o.age_seconds });
  if (upi) await giveUpUpiOrder(customerId, key);
  return orderForKey(customerId, key);
}

/** Its page still takes a screenshot afterwards (UPI_LATE_DAYS), should the money have gone out after all. */
async function giveUpUpiOrder(customerId: string | null, key: string): Promise<void> {
  const done = await transaction(async (q) => {
    const o = (await q<{ id: string }>(`SELECT o.id FROM orders o WHERE ${MINE} AND ${UNPAID_ONLINE} FOR UPDATE`, [customerId, key]))[0];
    // Read with the order locked, as a screenshot being sent does (submitUpiProof).
    if (!o || !(await q("SELECT 1 FROM upi_payments WHERE order_id = $1 AND status = 'waiting'", [o.id]))[0]) return false;
    return cancelUnpaidOnlineOrder(q, o.id, "Customer changed the order before paying");
  });
  if (done) invalidateCatalog();
}

/**
 * What this shopper's own unpaid order is holding, so their cart doesn't call the last piece sold out
 * because they are the one holding it. The next press takes that order up again or gives it up.
 */
export async function heldByKey(customerId: string | null, key: string): Promise<Held | null> {
  const rows = await sql<{ order_id: string; item: string; qty: number }>(
    `SELECT o.id AS order_id, CASE WHEN i.product_kind = 'vendor' THEN $3 || p.slug ELSE split_part(i.product_ref, '?', 1) END AS item, sum(i.qty)::int AS qty
       FROM orders o JOIN order_items i ON i.order_id = o.id LEFT JOIN vendor_products p ON p.id = i.product_ref AND i.product_kind = 'vendor'
      WHERE ${MINE} AND ${UNPAID_ONLINE}
      GROUP BY 1, 2`,
    [customerId, key, VENDOR_LINE_PREFIX],
  );
  return rows[0] ? { orderId: rows[0].order_id, qty: new Map(rows.map((r) => [r.item, r.qty])) } : null;
}

/**
 * Places an order, or answers with the one this key already placed. A phone that lost its connection
 * can't know whether the order went through; it sends the same request again, and one order exists.
 * The unique indexes on request_key decide when two arrive together. `limit` names whose rate limit counts.
 */
export async function placeOrderOnce(customerId: string | null, key: string, input: PlaceOrderInput, limit: string): Promise<PlacedOnce> {
  const hash = sha256(JSON.stringify(input));
  const before = await alreadyPlaced(customerId, key, hash);
  if (before) return before;

  await rateLimit(limit, 10, 10 * 60);
  await rateLimit(`order-mobile:${input.customer.mobile}`, 10, 60 * 60);
  if (input.paymentMethod === "cod" && !codEnabled()) {
    throw new ApiError(409, "cod_unavailable", `Cash on delivery isn't available right now. Please pay ${paysUpi() ? "by UPI" : "online"}.`);
  }
  // Cash on delivery only for signed-in customers: an account stands behind the order.
  if (input.paymentMethod === "cod" && !customerId) throw new ApiError(401, "sign_in_for_cod", "Please sign in to use cash on delivery.");
  if (input.paymentMethod === "upi") {
    if (!paysUpi()) throw new ApiError(409, "upi_unavailable", "Paying by UPI isn't available right now. Please choose another way to pay.");
    // The screenshot is sent from the order's own page, which needs an account.
    if (!customerId) throw new ApiError(401, "sign_in_for_upi", "Please sign in to pay by UPI.");
  }
  if (input.paymentMethod === "online" && !onlinePaymentsEnabled()) {
    throw new ApiError(503, "payments_unavailable", "Online payment isn't available right now. Please try again in a few minutes.");
  }
  releaseUnpaidOrdersSoon();
  housekeeping();

  let placed;
  try {
    placed = await placeOrder(input, customerId, { key, hash });
  } catch (err) {
    // The same request arrived twice at once and the other one placed the order.
    const twin = await alreadyPlaced(customerId, key, hash);
    if (twin) return twin;
    throw err;
  }
  const order = { number: placed.number, total: placed.total };
  if (input.paymentMethod === "cod") return { order, payment: null, paid: false, repeated: false };
  if (input.paymentMethod === "upi") return { order, payment: null, paid: false, repeated: false, upi: true };
  try {
    return { order, payment: await startOnlinePayment(placed), paid: false, repeated: false };
  } catch (err) {
    // Razorpay couldn't be reached and the order was cancelled: the same key may try afresh.
    await sql("UPDATE orders SET request_key = NULL WHERE id = $1 AND status = 'cancelled'", [placed.id]);
    throw err;
  }
}
