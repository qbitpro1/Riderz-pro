import "server-only";

import type { InvoiceAnswer, Order, OrderPart, PlacedOrder } from "@contract";
import { placeOrderSchema } from "@/components/cart/orderSchema";
import type { AccountOrderItem, CustomerSelf } from "@/lib/account/types";
import { sql, sqlOne } from "@/lib/db/client";
import { UNPAID_HOLD_MINUTES } from "@/lib/payments/types";
import { codEnabled } from "@/lib/server/cod";
import { appCustomer } from "./http";
import { customerInvoiceFor } from "@/lib/server/customer-invoice";
import { customerOrderDetail } from "@/lib/server/customers";
import { housekeeping } from "@/lib/server/housekeeping";
import { ApiError, rateLimit } from "@/lib/server/http";
import { placeOrder, type Held } from "@/lib/server/orders";
import { customerOrderPayment, giveUpUnpaidOrder, onlinePaymentsEnabled, releaseUnpaidOrdersSoon, startOnlinePayment } from "@/lib/server/payments";
import { razorpayKeys } from "@/lib/server/payments-razorpay";
import { reviewTargets } from "@/lib/server/reviews";
import { sha256 } from "@/lib/server/security";
import { VENDOR_LINE_PREFIX } from "@/lib/vendor/types";
import { z } from "@/lib/zod";

/** The app always says which total it showed, so nobody pays an amount they didn't see. */
export const appOrderSchema = placeOrderSchema.extend({ expectedTotal: z.number().int().min(0).max(1_000_000_000) });
type OrderInput = z.output<typeof appOrderSchema>;

/** Checkout on the phone closes itself after this long, well inside the time an unpaid order is held. */
const CHECKOUT_SECONDS = 15 * 60;

const KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;

/** The app makes one key per press of "Place order" and repeats it for every retry of that press. */
export function requestKey(req: Request): string {
  const key = req.headers.get("idempotency-key") ?? "";
  if (!KEY_RE.test(key)) throw new ApiError(400, "bad_key", "Please update the Riderzpro app and try again.");
  return key;
}

type Existing = { id: string; number: string; total: number; status: string; payment_method: string; payment_status: string; request_hash: string | null; age_seconds: number };

/** The order this key already placed, as the first answer gave it; null when there is none. */
async function alreadyPlaced(customerId: string, key: string, hash: string): Promise<PlacedOrder | null> {
  const o = await sqlOne<Existing>(
    `SELECT id, number, total, status, payment_method, payment_status, request_hash, extract(epoch FROM now() - created_at)::int AS age_seconds
       FROM orders WHERE customer_id = $1 AND request_key = $2`,
    [customerId, key],
  );
  if (!o) return null;
  if (o.request_hash !== hash) throw new ApiError(409, "key_reused", "Your cart changed since you pressed Place order. Please check it and try again.");
  const order = { number: o.number, total: o.total };
  if (o.payment_method !== "online") return { order, payment: null, paid: o.payment_status === "paid", repeated: true };
  if (o.payment_status !== "pending" && o.payment_status !== "failed") return { order, payment: null, paid: true, repeated: true };
  const left = UNPAID_HOLD_MINUTES * 60 - o.age_seconds;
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
    payment: { keyId: keys.keyId, razorpayOrderId: p.razorpay_order_id, amountPaise: p.amount_paise, currency: "INR", timeoutSeconds: Math.min(CHECKOUT_SECONDS, left) },
    paid: false,
    repeated: true,
  };
}

/** What became of a press of "Place order" whose answer never arrived. Places nothing. */
export async function orderForKey(customerId: string, key: string): Promise<{ number: string; total: number; status: string; paid: boolean } | null> {
  const o = await sqlOne<{ number: string; total: number; status: string; payment_status: string }>(
    "SELECT number, total, status, payment_status FROM orders WHERE customer_id = $1 AND request_key = $2",
    [customerId, key],
  );
  return o ? { number: o.number, total: o.total, status: o.status, paid: o.payment_status === "paid" } : null;
}

const UNPAID_ONLINE = "o.payment_method = 'online' AND o.payment_status IN ('pending','failed') AND o.status = 'placed'";

/**
 * The shopper changed how they pay (or their cart) before paying: the order of that earlier press is
 * cancelled and its stock is free again, unless Razorpay says it was paid. A cash order or a paid one
 * stays as it is. Answers with what the order is now; asking again gives the same answer.
 */
export async function giveUpKey(customerId: string, key: string): ReturnType<typeof orderForKey> {
  const o = await sqlOne<{ id: string; number: string; age_seconds: number }>(
    `SELECT o.id, o.number, extract(epoch FROM now() - o.created_at)::int AS age_seconds FROM orders o WHERE o.customer_id = $1 AND o.request_key = $2 AND ${UNPAID_ONLINE}`,
    [customerId, key],
  );
  if (o) await giveUpUnpaidOrder({ id: o.id, number: o.number, ageSeconds: o.age_seconds });
  return orderForKey(customerId, key);
}

/**
 * What this customer's own unpaid order is holding, so their cart doesn't call the last piece sold out
 * because they are the one holding it. The next press takes that order up again or gives it up.
 */
export async function heldByKey(customerId: string, key: string): Promise<Held | null> {
  const rows = await sql<{ order_id: string; item: string; qty: number }>(
    `SELECT o.id AS order_id, CASE WHEN i.product_kind = 'vendor' THEN $3 || p.slug ELSE split_part(i.product_ref, '?', 1) END AS item, sum(i.qty)::int AS qty
       FROM orders o JOIN order_items i ON i.order_id = o.id LEFT JOIN vendor_products p ON p.id = i.product_ref AND i.product_kind = 'vendor'
      WHERE o.customer_id = $1 AND o.request_key = $2 AND ${UNPAID_ONLINE}
      GROUP BY 1, 2`,
    [customerId, key, VENDOR_LINE_PREFIX],
  );
  return rows[0] ? { orderId: rows[0].order_id, qty: new Map(rows.map((r) => [r.item, r.qty])) } : null;
}

/** heldByKey for the request's customer and key; null (and no lookups) without a key. */
export async function heldFor(req: Request): Promise<Held | null> {
  if (!req.headers.has("idempotency-key")) return null;
  const me = await appCustomer(req);
  return me ? heldByKey(me.id, requestKey(req)) : null;
}

/**
 * Places an order, or answers with the one this key already placed. A phone that lost its connection
 * can't know whether the order went through; it sends the same request again, and one order exists.
 * The unique index on (customer_id, request_key) decides when two arrive together.
 */
export async function placeOrderOnce(me: CustomerSelf, key: string, input: OrderInput): Promise<PlacedOrder> {
  const hash = sha256(JSON.stringify(input));
  const before = await alreadyPlaced(me.id, key, hash);
  if (before) return before;

  await rateLimit(`order-customer:${me.id}`, 10, 10 * 60);
  await rateLimit(`order-mobile:${input.customer.mobile}`, 10, 60 * 60);
  if (input.paymentMethod === "cod" && !codEnabled()) {
    throw new ApiError(409, "cod_unavailable", "Cash on delivery isn't available right now. Please pay online.");
  }
  if (input.paymentMethod === "online" && !onlinePaymentsEnabled()) {
    throw new ApiError(503, "payments_unavailable", "Online payment isn't available right now. Please try again in a few minutes.");
  }
  releaseUnpaidOrdersSoon();
  housekeeping();

  let placed;
  try {
    placed = await placeOrder(input, me.id, { key, hash });
  } catch (err) {
    // The same request arrived twice at once and the other one placed the order.
    const twin = await alreadyPlaced(me.id, key, hash);
    if (twin) return twin;
    throw err;
  }
  const order = { number: placed.number, total: placed.total };
  if (input.paymentMethod === "cod") return { order, payment: null, paid: false, repeated: false };
  try {
    return { order, payment: await startOnlinePayment(placed), paid: false, repeated: false };
  } catch (err) {
    // Razorpay couldn't be reached and the order was cancelled: the same key may try afresh.
    await sql("UPDATE orders SET request_key = NULL WHERE id = $1 AND status = 'cancelled'", [placed.id]);
    throw err;
  }
}

/* --------------------------------------------------------------- my orders */

const NUMBER_RE = /^RZP-[A-Z0-9]{6}$/;
const notFound = () => new ApiError(404, "not_found", "Order not found.");

export function orderNumber(raw: string): string {
  const n = raw.toUpperCase();
  if (!NUMBER_RE.test(n)) throw notFound();
  return n;
}

/** The website's product link → what the app opens. */
function productOf(href: AccountOrderItem["href"]): OrderPart["items"][number]["product"] {
  const house = /^\/products\/([^/?]+)$/.exec(href ?? "");
  if (house) return { slug: house[1], seller: null };
  const seller = /^\/sellers\/([^/]+)\/([^/?]+)$/.exec(href ?? "");
  return seller ? { slug: seller[2], seller: seller[1] } : null;
}

export async function appOrder(customerId: string, number: string): Promise<Order> {
  const [o, pay, reviews] = await Promise.all([customerOrderDetail(customerId, number), customerOrderPayment(customerId, number), reviewTargets(customerId, number)]);
  if (!o) throw notFound();
  return {
    ...o,
    parts: o.parts.map((p) => ({ ...p, items: p.items.map(({ href, ...i }) => ({ ...i, product: productOf(href) })) })),
    payment: pay ? { method: pay.method, status: pay.status, label: pay.label, refundedRupees: pay.refundedRupees } : null,
    reviews: (reviews?.targets ?? []).map((t) => ({ productSlug: t.productSlug, title: t.title, reviewed: t.reviewed })),
  };
}

export async function appInvoice(customerId: string, number: string): Promise<InvoiceAnswer> {
  const found = await customerInvoiceFor(customerId, number);
  if (!found) throw notFound();
  return found.state === "issued" ? { state: "issued", invoice: found.invoice.snapshot } : { state: found.state };
}
