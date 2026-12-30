import "server-only";

import { ORDER_NUMBER } from "@/lib/orders/number";
import type { Bill, InvoiceAnswer, Order, OrderPart, UpiPayment } from "@contract";
import { placeOrderSchema } from "@/components/cart/orderSchema";
import type { AccountOrderItem } from "@/lib/account/types";
import { appCustomer } from "./http";
import { customerInvoiceFor, type FoundBill } from "@/lib/server/customer-invoice";
import { customerSellerBills } from "@/lib/server/seller-bills";
import { customerOrderDetail } from "@/lib/server/customers";
import { ApiError } from "@/lib/server/http";
import { heldByKey, requestKey } from "@/lib/server/order-once";
import type { Held } from "@/lib/server/orders";
import { customerOrderPayment } from "@/lib/server/payments";
import { UPI_ID, UPI_PAYEE, upiLink } from "@/lib/payments/upi";
import { qrPng, upiForCustomer } from "@/lib/server/upi";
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

const NUMBER_RE = ORDER_NUMBER;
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

/** Paying this order by UPI, with the link and the code while it can be paid. Null when it isn't paid this way. */
export async function appUpi(customerId: string, number: string): Promise<UpiPayment | null> {
  const u = await upiForCustomer(customerId, number);
  if (!u) return null;
  const link = u.canSend && !u.orderCancelled ? upiLink(u.amount, number) : null;
  return { ...u, id: UPI_ID, payee: UPI_PAYEE, link, qr: link && `data:image/png;base64,${(await qrPng(link)).toString("base64")}` };
}

export async function appOrder(customerId: string, number: string): Promise<Order> {
  const [o, pay, reviews, upi] = await Promise.all([customerOrderDetail(customerId, number), customerOrderPayment(customerId, number), reviewTargets(customerId, number), appUpi(customerId, number)]);
  if (!o) throw notFound();
  return {
    ...o,
    parts: o.parts.map((p) => ({ ...p, items: p.items.map(({ href, ...i }) => ({ ...i, product: productOf(href) })) })),
    payment: pay ? { method: pay.method, status: pay.status, label: pay.label, refundedRupees: pay.refundedRupees } : null,
    upiPayment: upi,
    reviews: (reviews?.targets ?? []).map((t) => ({ productSlug: t.productSlug, title: t.title, reviewed: t.reviewed })),
  };
}

/** A bill as the app reads it. One without GST travels as a receipt, which an installed app can already show. */
function toAppBill(key: string, seller: string, b: FoundBill): Bill {
  if (b.state === "receipt") return { key, seller, state: "issued", receipt: b.receipt, ...(b.mark ? { mark: b.mark } : {}) };
  if (b.state === "issued") {
    const i = b.invoice.snapshot;
    const mark = b.mark ? { mark: b.mark } : {};
    if (b.kind === "invoice") return { key, seller, state: "issued", invoice: i, ...mark };
    const { name, phone, address, city, state, pincode } = i.buyer;
    return {
      key, seller, state: "issued", ...mark,
      receipt: {
        number: i.number, placedAt: i.order.placedAt, from: { name: i.supplier.legalName, email: i.supplier.email, phone: i.supplier.phone },
        buyer: { name, phone, address, city, state, pincode },
        items: i.lines.map((l) => ({ title: l.title, variant: l.variant, qty: l.qty, unitPrice: l.rate, installPrice: 0, amount: l.amount, seller })),
        subtotal: i.totals.amount, delivery: 0, discount: 0, couponCode: null, total: i.totals.amount, payment: "",
      },
    };
  }
  return { key, seller, state: b.state === "none" ? "none" : "pending" };
}

/** Only what is delivered is in the answer: the two finders decide that, as for the website's pages. */
export async function appInvoice(customerId: string, number: string): Promise<InvoiceAnswer> {
  const found = await customerInvoiceFor(customerId, number);
  if (!found) throw notFound();
  const own = toAppBill("house", "Riderzpro", found);
  const sellers = (await customerSellerBills(customerId, number)).map((s) => toAppBill(s.key, s.seller, s.bill));
  const bills = [...(own.state === "none" ? [] : [own]), ...sellers];
  const first = own.state === "none" && sellers.length === 1 ? sellers[0] : own;
  if (first.invoice) return { state: "issued", invoice: first.invoice, bills };
  // An app from before receipts reads "none" and says there is no invoice from Riderzpro, which is so.
  return first.receipt ? { state: "none", receipt: first.receipt, bills } : { state: first.state === "pending" ? "pending" : "none", bills };
}
