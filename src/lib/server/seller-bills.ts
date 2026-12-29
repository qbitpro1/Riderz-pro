import "server-only";

import { sql, sqlOne, transaction, type Query } from "@/lib/db/client";
import { invoiceLines } from "@/components/vendor/orders/invoice";
import {
  GST_STATE_CODES,
  computeInvoice,
  financialYear,
  formatInvoiceNumber,
  rupeesInWords,
  sellerPrefix,
  stateForCode,
  type BillKind,
  type BillMark,
  type CustomerInvoiceSnapshot,
} from "@/lib/invoice/gst";
import { isOfflineOnly, type VendorOnboarding, type VendorStatus } from "@/lib/vendor/types";
import { gstinProblem } from "@/lib/vendor/validators";
import type { FoundBill, IssuedInvoice } from "./customer-invoice";
import { newId } from "./security";

/**
 * SELLERS' BILLS (marketplace)
 *
 * A seller's part of an order is the seller's sale, so its bill is in the seller's name: from its own tax
 * details, never Riderzpro's. It is made once, when the seller accepts the part, and stored with everything
 * printed on it, so the seller, the customer and the admin always open the same document.
 *
 *   registered for GST            tax invoice
 *   not registered (GST exempt)   bill of supply, no GST on it
 *   not checked yet (before KYC)  order receipt: it says nothing about the seller's tax
 *
 * Numbers run <seller's prefix>/<financial year>/<5 digits>, e.g. S01/26-27/00001, a series per seller, taken
 * as in customer-invoice.ts: inside the transaction that writes the bill, with the part's row locked, so there
 * are no gaps or repeats. A receipt carries the order number.
 *
 * A seller registered for GST with details missing gets no bill, and uses no number, until they are filled in.
 */

type Pickup = NonNullable<VendorOnboarding["shipping"]>["pickup"];

type PartRow = {
  id: string;
  vendor_id: string;
  status: string;
  store_name: string | null;
  vendor_status: VendorStatus;
  onboarding: VendorOnboarding | null;
  number: string;
  created_at: Date;
  total: number;
  channel: string;
  awaiting: boolean;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  address: string;
  city: string;
  state: string;
  pincode: string;
};
type ItemRow = { title: string; variant: string | null; unit_price: number; qty: number; hsn: string | null; gst_rate: number | null };

/** SQL condition: an online order still waiting for its money (AWAITING_PAYMENT_SQL in orders.ts, which uses this file). */
const AWAITING = "(o.payment_method = 'online' AND o.payment_status IN ('pending','failed'))";

/** What a seller registered for GST still has to give before a tax invoice can be made. */
export function missingForInvoice(tax: NonNullable<VendorOnboarding["tax"]>, pickup: Pickup | undefined): string[] {
  return [
    ...(tax.legalName?.trim() ? [] : ["the legal name on your GST certificate"]),
    ...(tax.gstin && !gstinProblem(tax.gstin) && stateForCode(tax.gstin.slice(0, 2)) ? [] : ["a valid GSTIN"]),
    ...(pickup?.line1 && pickup.city && pickup.pincode ? [] : ["your shop's address"]),
  ];
}

function kindFor(p: PartRow): BillKind {
  const tax = p.onboarding?.tax;
  return !tax || isOfflineOnly(p.vendor_status) ? "receipt" : tax.gstExempt ? "supply" : "invoice";
}

function buildSnapshot(p: PartRow, items: ItemRow[], kind: BillKind, number: string, at: Date): CustomerInvoiceSnapshot {
  const tax = p.onboarding?.tax;
  const pickup = p.onboarding?.shipping?.pickup;
  const shopName = p.store_name || "Seller";
  const gstin = kind === "invoice" ? tax!.gstin! : "";
  // A registered seller supplies from the state it is registered in.
  const state = gstin ? stateForCode(gstin.slice(0, 2))! : (pickup?.state ?? "");
  const shop = p.channel === "store";
  // Over the counter the place of supply is the shop.
  const buyerState = shop && state ? state : p.state;

  let bill: Pick<CustomerInvoiceSnapshot, "intraState" | "lines" | "totals">;
  if (kind === "invoice") {
    bill = computeInvoice(
      items.map((i) => ({ kind: "goods", title: i.title, variant: i.variant, qty: i.qty, unitPrice: i.unit_price, hsn: i.hsn ?? "", gstRate: i.gst_rate ?? 18 })),
      { supplierState: state, buyerState },
    );
  } else {
    const lines = invoiceLines(
      items.map((i, n) => ({ id: String(n), productKind: "vendor" as const, productRef: "", title: i.title, variant: i.variant, unitPrice: i.unit_price, installPrice: 0, qty: i.qty, lineTotal: i.unit_price * i.qty, hsn: i.hsn })),
      { gstExempt: true, intraState: true },
    ).map((l) => ({ ...l, kind: "goods" as const }));
    const amount = lines.reduce((n, l) => n + l.amount, 0);
    bill = { intraState: true, lines, totals: { taxable: amount, cgst: 0, sgst: 0, igst: 0, amount } };
  }

  return {
    version: 1,
    number,
    issuedAt: at.toISOString(),
    order: { number: p.number, placedAt: new Date(p.created_at).toISOString(), total: p.total },
    supplier: {
      legalName: (kind !== "receipt" && tax?.legalName) || shopName,
      tradeName: shopName,
      gstin,
      address: pickup ? [pickup.line1, pickup.line2, `${pickup.city} ${pickup.pincode}`].filter(Boolean).join(", ") : "",
      stateCode: GST_STATE_CODES[state] ?? "",
      state,
      email: "",
      phone: "",
    },
    buyer: {
      name: p.customer_name,
      phone: p.customer_phone,
      email: p.customer_email,
      ...(shop ? { address: "Bought in the shop", city: "", state: buyerState, pincode: "" } : { address: p.address, city: p.city, state: p.state, pincode: p.pincode }),
    },
    placeOfSupply: { state: buyerState, code: GST_STATE_CODES[buyerState] ?? null },
    ...bill,
    amountInWords: rupeesInWords(bill.totals.amount),
    ...(shop ? { shop: true } : {}),
    sellerItems: [],
  };
}

type BillRow = { kind: BillKind; number: string; issued_at: Date; snapshot: CustomerInvoiceSnapshot };
type Made = { kind: BillKind; invoice: IssuedInvoice };
const toMade = (r: BillRow): Made => ({ kind: r.kind, invoice: { number: r.number, issuedAt: new Date(r.issued_at).toISOString(), snapshot: r.snapshot } });

/** The seller's prefix and its next number of the financial year. Call inside a transaction. */
async function nextNumber(q: Query, vendorId: string, fy: string): Promise<{ seq: number; number: string }> {
  const find = () => q<{ no: number }>("SELECT no FROM seller_bill_prefixes WHERE vendor_id = $1", [vendorId]);
  let prefix = (await find())[0];
  if (!prefix) {
    // Two first bills at the same moment: the second waits here, then reads the first one's prefix.
    await q("INSERT INTO seller_bill_prefixes (vendor_id) VALUES ($1) ON CONFLICT (vendor_id) DO NOTHING", [vendorId]);
    prefix = (await find())[0];
  }
  const rows = await q<{ last_no: number }>(
    `INSERT INTO seller_bill_series (vendor_id, fy, last_no) VALUES ($1, $2, 1)
     ON CONFLICT (vendor_id, fy) DO UPDATE SET last_no = seller_bill_series.last_no + 1
     RETURNING last_no`,
    [vendorId, fy],
  );
  const seq = Number(rows[0].last_no);
  return { seq, number: formatInvoiceNumber(fy, seq, sellerPrefix(Number(prefix.no))) };
}

/**
 * Makes the bill of one seller's part, once; a repeat call answers the one already made. Null for a part that
 * isn't accepted, was cancelled or returned, or isn't paid for yet. `opts.at` is for tests only.
 */
export async function issueSellerBill(vendorOrderId: string, opts: { at?: Date } = {}): Promise<Made | { missing: string[] } | null> {
  return transaction(async (q) => {
    // The part's row lock makes two issues of the same part wait for each other, and for a cancellation.
    const p = (
      await q<PartRow>(
        `SELECT vo.id, vo.vendor_id, vo.status, v.store_name, v.status AS vendor_status, v.onboarding,
                o.number, o.created_at, o.total, o.channel, ${AWAITING} AS awaiting,
                o.customer_name, o.customer_phone, o.customer_email, o.address, o.city, o.state, o.pincode
           FROM vendor_orders vo JOIN orders o ON o.id = vo.order_id JOIN vendors v ON v.id = vo.vendor_id
          WHERE vo.id = $1 FOR UPDATE OF vo`,
        [vendorOrderId],
      )
    )[0];
    if (!p) return null;
    const old = (await q<BillRow>("SELECT kind, number, issued_at, snapshot FROM seller_bills WHERE vendor_order_id = $1", [vendorOrderId]))[0];
    if (old) return toMade(old);
    if (p.awaiting || ["new", "cancelled", "returned"].includes(p.status)) return null;

    const kind = kindFor(p);
    if (kind === "invoice") {
      const missing = missingForInvoice(p.onboarding!.tax!, p.onboarding?.shipping?.pickup);
      if (missing.length) return { missing };
    }
    const items = await q<ItemRow>(
      `SELECT i.title, i.variant, i.unit_price, i.qty, coalesce(i.hsn, vp.hsn) AS hsn, coalesce(i.gst_rate, vp.gst_rate) AS gst_rate
         FROM order_items i LEFT JOIN vendor_products vp ON vp.id = i.product_ref AND i.product_kind = 'vendor'
        WHERE i.vendor_order_id = $1 ORDER BY i.title, i.variant, i.id`,
      [vendorOrderId],
    );
    if (items.length === 0) return null;

    const at = opts.at ?? new Date();
    const fy = financialYear(at);
    const { seq, number } = kind === "receipt" ? { seq: null, number: p.number } : await nextNumber(q, p.vendor_id, fy);
    const snapshot = buildSnapshot(p, items, kind, number, at);
    await q(
      `INSERT INTO seller_bills (id, vendor_order_id, vendor_id, kind, number, fy, seq, issued_at, total, snapshot)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [newId("sbl"), vendorOrderId, p.vendor_id, kind, number, fy, seq, at.toISOString(), snapshot.totals.amount, JSON.stringify(snapshot)],
    );
    return { kind, invoice: { number, issuedAt: at.toISOString(), snapshot } };
  });
}

/** issueSellerBill where a failure must not undo or stop anything: it is logged, and the bill is made later. */
export async function tryIssueSellerBill(vendorOrderId: string): Promise<boolean> {
  try {
    const made = await issueSellerBill(vendorOrderId);
    return made !== null && "invoice" in made;
  } catch (err) {
    console.error("[seller-bills] could not make the bill:", err instanceof Error ? err.message : err);
    return false;
  }
}

/**
 * Makes the bills that are still missing (housekeeping): one that failed, or a part accepted before bills were
 * stored. A shop-counter sale has its bill once it is handed over, because many are never collected.
 */
export async function issueMissingSellerBills(limit = 200): Promise<number> {
  const rows = await sql<{ id: string }>(
    `SELECT vo.id FROM vendor_orders vo JOIN orders o ON o.id = vo.order_id
      WHERE vo.status NOT IN ('new','cancelled','returned') AND (o.channel <> 'store' OR vo.status = 'delivered') AND NOT ${AWAITING}
        AND NOT EXISTS (SELECT 1 FROM seller_bills b WHERE b.vendor_order_id = vo.id)
      ORDER BY vo.accepted_at DESC NULLS LAST, vo.id LIMIT $1`,
    [limit],
  );
  let made = 0;
  for (const r of rows) if (await tryIssueSellerBill(r.id)) made++;
  return made;
}

/* ------------------------------------------------------------- who sees it */

type FindRow = { id: string; number: string; status: string; delivered_at: Date | null; cancelled_at: Date | null; returned_at: Date | null; store_name: string | null };
const FIND = `SELECT vo.id, o.number, vo.status, vo.delivered_at, vo.cancelled_at, vo.returned_at, v.store_name
  FROM vendor_orders vo JOIN orders o ON o.id = vo.order_id JOIN vendors v ON v.id = vo.vendor_id`;

async function findFor(p: FindRow, who: "customer" | "staff"): Promise<FoundBill> {
  const orderNumber = p.number;
  const delivered = p.delivered_at !== null || ["delivered", "return_requested", "returned"].includes(p.status);
  // As for Riderzpro's own (customer-invoice.ts): before delivery a customer gets no bill, whichever way they ask.
  if (who === "customer" && !delivered) return { state: p.status === "cancelled" ? "none" : p.status === "new" ? "pending" : "waiting", orderNumber };
  const bill = await issueSellerBill(p.id);
  if (!bill) return { state: p.status === "new" ? "pending" : "none", orderNumber };
  if ("missing" in bill) return { state: "incomplete", missing: bill.missing, orderNumber };
  const at = p.status === "cancelled" ? p.cancelled_at : p.returned_at;
  const mark: BillMark | null = p.status === "cancelled" || p.status === "returned" ? { state: p.status, at: at ? new Date(at).toISOString() : null } : null;
  return { state: "issued", ...bill, mark };
}

/** One seller's bill in one of the customer's own orders, once that part is delivered. */
export async function customerSellerBill(customerId: string, orderNumber: string, vendorOrderId: string): Promise<FoundBill | null> {
  const p = await sqlOne<FindRow>(`${FIND} WHERE vo.id = $1 AND o.number = $2 AND o.customer_id = $3`, [vendorOrderId, orderNumber, customerId]);
  return p && findFor(p, "customer");
}

/** Every seller's bill in one of the customer's orders, for the app. */
export async function customerSellerBills(customerId: string, orderNumber: string): Promise<{ key: string; seller: string; bill: FoundBill }[]> {
  const parts = await sql<FindRow>(`${FIND} WHERE o.number = $1 AND o.customer_id = $2 ORDER BY vo.created_at, vo.id`, [orderNumber, customerId]);
  return Promise.all(parts.map(async (p) => ({ key: p.id, seller: p.store_name ?? "Riderzpro seller", bill: await findFor(p, "customer") })));
}

/** The seller's own copy, from the moment it accepted the order. Another seller's answers null. */
export async function vendorSellerBill(vendorId: string, vendorOrderId: string): Promise<FoundBill | null> {
  const p = await sqlOne<FindRow>(`${FIND} WHERE vo.id = $1 AND vo.vendor_id = $2 AND NOT ${AWAITING}`, [vendorOrderId, vendorId]);
  return p && findFor(p, "staff");
}

/** For the admin area. */
export async function adminSellerBill(orderId: string, vendorOrderId: string): Promise<FoundBill | null> {
  const p = await sqlOne<FindRow>(`${FIND} WHERE vo.id = $1 AND o.id = $2`, [vendorOrderId, orderId]);
  return p && findFor(p, "staff");
}
