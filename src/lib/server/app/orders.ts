import "server-only";

import type { InvoiceAnswer, Order, OrderPart } from "@contract";
import { placeOrderSchema } from "@/components/cart/orderSchema";
import type { AccountOrderItem } from "@/lib/account/types";
import { appCustomer } from "./http";
import { customerInvoiceFor } from "@/lib/server/customer-invoice";
import { customerOrderDetail } from "@/lib/server/customers";
import { ApiError } from "@/lib/server/http";
import { heldByKey, requestKey } from "@/lib/server/order-once";
import type { Held } from "@/lib/server/orders";
import { customerOrderPayment } from "@/lib/server/payments";
import { reviewTargets } from "@/lib/server/reviews";
import { z } from "@/lib/zod";

/** The app always says which total it showed, so nobody pays an amount they didn't see. */
export const appOrderSchema = placeOrderSchema.extend({ expectedTotal: z.number().int().min(0).max(1_000_000_000) });

/** heldByKey for the request's customer and key; null (and no lookups) without a key. */
export async function heldFor(req: Request): Promise<Held | null> {
  if (!req.headers.has("idempotency-key")) return null;
  const me = await appCustomer(req);
  return me ? heldByKey(me.id, requestKey(req)) : null;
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
  if (found.state === "issued") return { state: "issued", invoice: found.invoice.snapshot };
  // An app from before receipts reads "none" and says there is no invoice from Riderzpro, which is so.
  return found.state === "receipt" ? { state: "none", receipt: found.receipt } : { state: found.state };
}
