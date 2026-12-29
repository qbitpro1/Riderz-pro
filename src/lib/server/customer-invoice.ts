import "server-only";

import { sql, sqlOne, transaction, type Query } from "@/lib/db/client";
import { departmentsFor } from "./catalog";
import { parseLineId } from "@/lib/shopify/variants";
import {
  GST_STATE_CODES,
  TAX_CODES,
  computeInvoice,
  financialYear,
  formatInvoiceNumber,
  goodsTax,
  rupeesInWords,
  type BillKind,
  type BillMark,
  type CustomerInvoiceSnapshot,
  type InvoiceInputLine,
  type InvoiceSupplier,
} from "@/lib/invoice/gst";
import type { OrderReceipt } from "@/lib/invoice/receipt";
import { gstRegistered, invoiceSupplier } from "@/lib/invoice/supplier";
import { SITE } from "@/lib/data/site";
import { orderPaymentLabel } from "./payments";
import { newId } from "./security";

/**
 * CUSTOMER TAX INVOICES (Riderzpro's own sales)
 *
 * One invoice per order, for what Riderzpro itself supplies: its own products, their installation and
 * the delivery charge. Marketplace items are sold and invoiced by their sellers (seller portal), so they
 * are listed on this invoice for reference only, outside its totals. An order with only seller items
 * and free delivery gets no Riderzpro invoice.
 *
 * The customer can open it once their goods are delivered; Riderzpro's staff from confirmation on.
 * A seller's own bill is in seller-bills.ts.
 *
 * Numbers run RZP/<financial year>/<5 digits>, from 00001 each April (India time). The next number is
 * taken from invoice_series inside the same transaction that writes the invoice, holding the order's
 * row lock: the series row stays locked until commit, so two invoices never share a number, and a
 * rollback gives the number back (no gaps).
 */

type OrderRow = {
  id: string;
  number: string;
  status: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  address: string;
  city: string;
  state: string;
  pincode: string;
  shipping: number;
  discount: number;
  coupon_code: string | null;
  total: number;
  created_at: Date;
  receipt_at: Date | null;
};

type ItemRow = {
  vendor_order_id: string | null;
  product_kind: "house" | "vendor";
  product_ref: string;
  title: string;
  variant: string | null;
  unit_price: number;
  install_price: number;
  qty: number;
  store_name: string | null;
};

/** Takes the next number of the financial year `at` falls in. Call inside a transaction. */
export async function allocateInvoiceNumber(q: Query, at: Date): Promise<{ fy: string; seq: number; number: string }> {
  const fy = financialYear(at);
  const rows = await q<{ last_no: number }>(
    `INSERT INTO invoice_series (fy, last_no) VALUES ($1, 1)
     ON CONFLICT (fy) DO UPDATE SET last_no = invoice_series.last_no + 1
     RETURNING last_no`,
    [fy],
  );
  const seq = Number(rows[0].last_no);
  return { fy, seq, number: formatInvoiceNumber(fy, seq) };
}

function departmentOf(productRef: string, departments: Map<string, string>): string | null {
  const slug = parseLineId(productRef)?.slug;
  return (slug && departments.get(slug)) || null;
}

/**
 * Spreads a coupon discount over the goods and installation lines in proportion to their amounts
 * (what rounding leaves over goes to the lines that still have room), never more than a line's own amount. Delivery is not
 * discounted here: a free-delivery coupon already sets the delivery charge to 0.
 */
function spreadDiscount(input: InvoiceInputLine[], discount: number) {
  const lines = input.filter((l) => l.kind !== "delivery");
  const base = lines.reduce((n, l) => n + l.unitPrice * l.qty, 0);
  if (discount <= 0 || base <= 0) return;
  const total = Math.min(discount, base);
  let left = total;
  const shares = lines.map((l) => Math.floor((total * l.unitPrice * l.qty) / base));
  for (const n of shares) left -= n;
  for (let i = lines.length - 1; i >= 0; i--) {
    const more = Math.min(left, lines[i].unitPrice * lines[i].qty - shares[i]);
    lines[i].discount = shares[i] + more;
    left -= more;
  }
}

function buildSnapshot(supplier: InvoiceSupplier, o: OrderRow, items: ItemRow[], number: string, issuedAt: Date, departments: Map<string, string>): CustomerInvoiceSnapshot | null {
  const input: InvoiceInputLine[] = [];
  for (const i of items.filter((i) => i.product_kind === "house" && !i.vendor_order_id)) {
    const tax = goodsTax(departmentOf(i.product_ref, departments));
    input.push({ kind: "goods", title: i.title, variant: i.variant, qty: i.qty, unitPrice: i.unit_price, ...tax });
    if (i.install_price > 0) {
      input.push({ kind: "installation", title: `Installation: ${i.title}`, variant: null, qty: i.qty, unitPrice: i.install_price, ...TAX_CODES.installation });
    }
  }
  if (o.shipping > 0) {
    input.push({ kind: "delivery", title: "Delivery charge", variant: null, qty: 1, unitPrice: o.shipping, ...TAX_CODES.delivery });
  }
  if (input.length === 0) return null;
  spreadDiscount(input, o.discount);

  const { intraState, lines, totals } = computeInvoice(input, { supplierState: supplier.state, buyerState: o.state });
  return {
    version: 1,
    number,
    issuedAt: issuedAt.toISOString(),
    order: { number: o.number, placedAt: new Date(o.created_at).toISOString(), total: o.total },
    supplier,
    buyer: {
      name: o.customer_name,
      phone: o.customer_phone,
      email: o.customer_email,
      address: o.address,
      city: o.city,
      state: o.state,
      pincode: o.pincode,
    },
    placeOfSupply: { state: o.state, code: GST_STATE_CODES[o.state] ?? null },
    intraState,
    lines,
    totals,
    amountInWords: rupeesInWords(totals.amount),
    ...(o.coupon_code && o.discount > 0 ? { coupon: { code: o.coupon_code, discount: o.discount } } : {}),
    sellerItems: items
      .filter((i) => i.vendor_order_id)
      .map((i) => ({ title: i.title, variant: i.variant, qty: i.qty, amount: i.unit_price * i.qty, seller: i.store_name ?? "Riderzpro seller" })),
  };
}

export type IssuedInvoice = { number: string; issuedAt: string; snapshot: CustomerInvoiceSnapshot };

const toIssued = (r: { number: string; issued_at: Date; snapshot: CustomerInvoiceSnapshot }): IssuedInvoice => ({
  number: r.number,
  issuedAt: new Date(r.issued_at).toISOString(),
  snapshot: r.snapshot,
});

/**
 * Issues the order's invoice, once. A repeat call answers the invoice already issued. Answers null
 * for an unknown or cancelled order, one with nothing Riderzpro invoices, or one that has a receipt instead. Call when the order is
 * confirmed or paid. `opts.at` is for tests only (the issue time decides the financial year).
 */
export async function issueCustomerInvoice(orderId: string, opts: { at?: Date } = {}): Promise<IssuedInvoice | null> {
  return transaction(async (q) => {
    // The order's row lock serialises two issues of the same order.
    const o = (
      await q<OrderRow>(
        `SELECT id, number, status, customer_name, customer_phone, customer_email, address, city, state, pincode,
                shipping, discount, coupon_code, total, created_at, receipt_at
           FROM orders WHERE id = $1 FOR UPDATE`,
        [orderId],
      )
    )[0];
    if (!o) return null;
    const existing = (
      await q<{ number: string; issued_at: Date; snapshot: CustomerInvoiceSnapshot }>(
        "SELECT number, issued_at, snapshot FROM customer_invoices WHERE order_id = $1",
        [orderId],
      )
    )[0];
    if (existing) return toIssued(existing);
    const supplier = invoiceSupplier();
    if (o.status === "cancelled" || o.receipt_at) return null;
    if (!supplier) {
      await giveReceipt(q, orderId);
      return null;
    }

    const items = await q<ItemRow>(
      `SELECT i.vendor_order_id, i.product_kind, i.product_ref, i.title, i.variant, i.unit_price, i.install_price, i.qty,
              v.store_name
         FROM order_items i
         LEFT JOIN vendor_orders vo ON vo.id = i.vendor_order_id
         LEFT JOIN vendors v ON v.id = vo.vendor_id
        WHERE i.order_id = $1 ORDER BY i.id`,
      [orderId],
    );
    const at = opts.at ?? new Date();
    const departments = await departmentsFor(
      items.filter((i) => i.product_kind === "house").map((i) => parseLineId(i.product_ref)?.slug ?? ""),
      q,
    );
    // Check there is something to invoice before taking a number.
    if (!buildSnapshot(supplier, o, items, "", at, departments)) return null;
    const { fy, seq, number } = await allocateInvoiceNumber(q, at);
    const snapshot = buildSnapshot(supplier, o, items, number, at, departments)!;
    await q(
      `INSERT INTO customer_invoices (id, order_id, number, fy, seq, issued_at, total, snapshot)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [newId("inv"), orderId, number, fy, seq, at.toISOString(), snapshot.totals.amount, JSON.stringify(snapshot)],
    );
    return { number, issuedAt: at.toISOString(), snapshot };
  });
}

/** Statuses at which an invoice is due (it is issued on first view if the hook has not run yet). */
const INVOICEABLE = new Set(["confirmed", "completed"]);

/**
 * A bill as somebody may see it. "pending": the order isn't confirmed. "waiting": it is, but the customer gets
 * the bill once the goods are delivered. "none": there is nothing to bill, or it was cancelled before any bill.
 */
export type FoundBill =
  | { state: "issued"; kind: BillKind; invoice: IssuedInvoice; mark: BillMark | null }
  | { state: "receipt"; receipt: OrderReceipt; mark: BillMark | null }
  /** A seller's tax details are missing: `missing` says which. */
  | { state: "incomplete"; missing: string[]; orderNumber: string }
  | { state: "pending" | "waiting" | "none"; orderNumber: string };

/**
 * Called in the transaction that confirms or closes an order: while Riderzpro isn't registered for GST the
 * order gets a receipt, for good. One that already has a tax invoice keeps it.
 */
export async function giveReceipt(q: Query, orderId: string): Promise<void> {
  if (gstRegistered()) return;
  await q("UPDATE orders o SET receipt_at = now() WHERE o.id = $1 AND o.receipt_at IS NULL AND NOT EXISTS (SELECT 1 FROM customer_invoices c WHERE c.order_id = o.id)", [orderId]);
}

/** SQL condition on orders o: something in it is invoiced by Riderzpro (what buildSnapshot puts on lines). */
const RIDERZPRO_INVOICES = "(o.shipping > 0 OR EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.product_kind = 'house' AND i.vendor_order_id IS NULL))";

/**
 * Issues the invoices whose issue failed when their order was confirmed, oldest first (housekeeping). Orders
 * confirmed before Riderzpro registered for GST have a receipt and are left alone.
 */
export async function issueMissingInvoices(limit = 200): Promise<number> {
  if (!gstRegistered()) return 0;
  const rows = await sql<{ id: string }>(
    `SELECT o.id FROM orders o
      WHERE o.status IN ('confirmed','completed') AND o.receipt_at IS NULL AND ${RIDERZPRO_INVOICES}
        AND NOT EXISTS (SELECT 1 FROM customer_invoices c WHERE c.order_id = o.id)
      ORDER BY o.created_at, o.id LIMIT $1`,
    [limit],
  );
  let issued = 0;
  for (const r of rows) if (await issueCustomerInvoice(r.id)) issued++;
  return issued;
}

/** The receipt of an order that has one (giveReceipt), with everything in it, sellers' items too. */
async function receiptFor(orderId: string): Promise<OrderReceipt | null> {
  const o = await sqlOne<OrderRow & { subtotal: number }>(
    `SELECT id, number, status, customer_name, customer_phone, customer_email, address, city, state, pincode,
            subtotal, shipping, discount, coupon_code, total, created_at, receipt_at
       FROM orders WHERE id = $1 AND receipt_at IS NOT NULL`,
    [orderId],
  );
  if (!o) return null;
  const items = await sql<ItemRow & { line_total: number }>(
    `SELECT i.vendor_order_id, i.product_kind, i.product_ref, i.title, i.variant, i.unit_price, i.install_price, i.qty, i.line_total, v.store_name
       FROM order_items i LEFT JOIN vendor_orders vo ON vo.id = i.vendor_order_id LEFT JOIN vendors v ON v.id = vo.vendor_id
      WHERE i.order_id = $1 ORDER BY i.id`,
    [orderId],
  );
  return {
    number: o.number,
    placedAt: new Date(o.created_at).toISOString(),
    from: { name: SITE.name, email: SITE.email, phone: SITE.phone },
    buyer: { name: o.customer_name, phone: o.customer_phone, address: o.address, city: o.city, state: o.state, pincode: o.pincode },
    items: items.map((i) => ({
      title: i.title, variant: i.variant, qty: i.qty, unitPrice: i.unit_price, installPrice: i.install_price, amount: i.line_total,
      seller: i.vendor_order_id ? (i.store_name ?? "Riderzpro seller") : null,
    })),
    subtotal: o.subtotal,
    delivery: o.shipping,
    discount: o.discount,
    couponCode: o.coupon_code,
    total: o.total,
    payment: (await orderPaymentLabel(orderId)) ?? "",
  };
}

type FindRow = { id: string; number: string; status: string; delivered: boolean; house_returned_at: Date | null; bills: boolean };
/** `bills`: Riderzpro has, or will have, a bill or a receipt for this order. */
const FIND_COLS = `o.id, o.number, o.status, (o.house_delivered_at IS NOT NULL OR o.status = 'completed') AS delivered, o.house_returned_at,
  (o.receipt_at IS NOT NULL OR ${RIDERZPRO_INVOICES}) AS bills`;

async function findFor(o: FindRow | null, who: "customer" | "staff"): Promise<FoundBill | null> {
  if (!o) return null;
  const orderNumber = o.number;
  // Decided here, for the website and the app alike: before delivery a customer gets no bill.
  if (who === "customer" && !o.delivered) {
    if (o.status === "cancelled") return { state: "none", orderNumber };
    if (o.status === "placed") return { state: "pending", orderNumber };
    return { state: o.bills || !gstRegistered() ? "waiting" : "none", orderNumber };
  }
  const mark: BillMark | null = o.status === "cancelled" ? { state: "cancelled", at: null } : o.house_returned_at ? { state: "returned", at: new Date(o.house_returned_at).toISOString() } : null;
  const row = await sqlOne<{ number: string; issued_at: Date; snapshot: CustomerInvoiceSnapshot }>(
    "SELECT number, issued_at, snapshot FROM customer_invoices WHERE order_id = $1",
    [o.id],
  );
  if (row) return { state: "issued", kind: "invoice", invoice: toIssued(row), mark };
  if (INVOICEABLE.has(o.status)) {
    const issued = await issueCustomerInvoice(o.id);
    if (issued) return { state: "issued", kind: "invoice", invoice: issued, mark };
  }
  // Also a cancelled order's receipt, marked as cancelled, for the staff.
  const receipt = await receiptFor(o.id);
  if (receipt) return { state: "receipt", receipt, mark };
  return { state: o.status === "placed" ? "pending" : "none", orderNumber };
}

/** Riderzpro's bill of one of the customer's own orders (by order number), once delivered. Another customer's order answers null. */
export async function customerInvoiceFor(customerId: string, orderNumber: string): Promise<FoundBill | null> {
  return findFor(await sqlOne<FindRow>(`SELECT ${FIND_COLS} FROM orders o WHERE o.number = $1 AND o.customer_id = $2`, [orderNumber, customerId]), "customer");
}

/** For the admin area (by order id). */
export async function adminInvoiceFor(orderId: string): Promise<FoundBill | null> {
  return findFor(await sqlOne<FindRow>(`SELECT ${FIND_COLS} FROM orders o WHERE o.id = $1`, [orderId]), "staff");
}

/** For Riderzpro's own seller panel: only orders with something of Riderzpro's in them, once paid for (as in its list). */
export async function houseInvoiceFor(orderId: string): Promise<FoundBill | null> {
  return findFor(
    await sqlOne<FindRow>(
      `SELECT ${FIND_COLS} FROM orders o
        WHERE o.id = $1 AND EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.product_kind = 'house')
          AND NOT (o.payment_method = 'online' AND o.payment_status IN ('pending','failed'))`,
      [orderId],
    ),
    "staff",
  );
}
