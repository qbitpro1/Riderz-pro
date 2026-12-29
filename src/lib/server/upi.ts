import "server-only";

import { createHash } from "node:crypto";
import qrcode from "qrcode-generator";
import { sql, sqlOne, transaction } from "@/lib/db/client";
import { rupeesToPaise } from "@/lib/payments/signature";
import { cleanReference, proofHref, REFERENCE_RE, UPI_HOLD_HOURS, UPI_LATE_DAYS, upiLink, type UpiAdminView, type UpiCustomerView, type UpiStatus } from "@/lib/payments/upi";
import { giveReceipt } from "./customer-invoice";
import { dropFile, saveFile } from "./files";
import { ApiError, rateLimit } from "./http";
import { emailTeamUpiToCheck } from "./order-emails";
import { notifySellersOfOrder } from "./orders";
import { onOrderConfirmed } from "./payments-hooks";
import { newId, sha256 } from "./security";
import { audit } from "./vendors";

/**
 * UPI PAYMENTS A PERSON CHECKS (the rules are in src/lib/payments/upi.ts)
 *
 *   1. placeOrder (orders.ts) with method "upi" makes an online order that waits for its money, and its row here.
 *   2. The customer pays our QR code and sends the screenshot: submitUpiProof. From then on nothing cancels the
 *      order by itself; before that it is cancelled when its hold ends (releaseUnpaidOrders in payments.ts).
 *   3. The team looks for the money in the bank account and decides: decideUpiProof. Approving is the only thing
 *      that marks the order paid. It names the exact screenshot that was looked at.
 *
 * The order's row is always locked first, so sending, deciding, running out and cancelling can't cross.
 */

const iso = (d: Date | string) => new Date(d).toISOString();

type Row = { id: string; number: string; order_status: string; status: UpiStatus; amount: number; hold_until: Date; late: boolean };
const COLS = `o.id, o.number, o.status AS order_status, u.status, u.amount, u.hold_until, o.created_at < now() - make_interval(days => ${UPI_LATE_DAYS}) AS late`;

/** A cancelled order too, for a while: the customer may have paid and only then lost the page. */
const mayStillSend = (r: Row) => (r.status === "waiting" || r.status === "rejected") && (r.order_status === "placed" || (r.order_status === "cancelled" && !r.late));

/** For the customer's own order page. Null when the order isn't theirs or isn't paid this way. */
export async function upiForCustomer(customerId: string, number: string): Promise<UpiCustomerView | null> {
  const r = await sqlOne<Row & { reason: string | null }>(
    `SELECT ${COLS}, (SELECT p.reason FROM upi_proofs p WHERE p.order_id = o.id ORDER BY p.submitted_at DESC, p.id LIMIT 1) AS reason
       FROM orders o JOIN upi_payments u ON u.order_id = o.id WHERE o.number = $1 AND o.customer_id = $2`,
    [number, customerId],
  );
  if (!r) return null;
  return { status: r.status, amount: r.amount, holdUntil: iso(r.hold_until), reason: r.status === "rejected" ? r.reason : null, canSend: mayStillSend(r), orderCancelled: r.order_status === "cancelled" };
}

/** A PNG of the QR code that says `text`, large enough to print, with the white edge scanners need. */
export async function qrPng(text: string): Promise<Buffer> {
  const code = qrcode(0, "M");
  code.addData(text, "Byte");
  code.make();
  const n = code.getModuleCount();
  const edge = 4;
  const side = n + 2 * edge;
  const dots = Buffer.alloc(side * side, 255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) dots[(y + edge) * side + x + edge] = 0;
  const sharp = (await import("sharp")).default;
  const scale = Math.ceil(800 / side);
  return sharp(dots, { raw: { width: side, height: side, channels: 1 } }).resize(side * scale, side * scale, { kernel: "nearest" }).png().toBuffer();
}

/** The QR code that pays for the customer's own order; null when there is nothing to pay on it now. */
export async function upiQrFor(customerId: string, number: string): Promise<Buffer | null> {
  const v = await upiForCustomer(customerId, number);
  return v && v.canSend && !v.orderCancelled ? qrPng(upiLink(v.amount, number)) : null;
}

const refuse = (r: Row): never => {
  if (r.status === "submitted") throw new ApiError(409, "already_sent", "We already have your screenshot and are checking it.");
  if (r.status === "approved") throw new ApiError(409, "already_paid", "This order is already paid.");
  throw new ApiError(409, "too_late", "This order can't be paid any more. If you have paid, please contact us with your order number.");
};

/** The customer's screenshot, with the transaction ID if they give it. */
export async function submitUpiProof(customerId: string, number: string, file: File, typedReference: string): Promise<void> {
  const reference = cleanReference(typedReference);
  if (reference && !REFERENCE_RE.test(reference)) {
    throw new ApiError(400, "invalid", "Check the transaction ID.", { reference: "Usually 12 digits. Copy it from your UPI app, or leave it empty." });
  }
  const before = await sqlOne<Row>(`SELECT ${COLS} FROM orders o JOIN upi_payments u ON u.order_id = o.id WHERE o.number = $1 AND o.customer_id = $2`, [number, customerId]);
  if (!before) throw new ApiError(404, "not_found", "Order not found.");
  if (!mayStillSend(before)) refuse(before);
  await rateLimit(`upi-proof:${customerId}`, 15, 60 * 60);

  // The picture as it was sent identifies it; what is stored is made smaller.
  const hash = createHash("sha256").update(new Uint8Array(await file.arrayBuffer())).digest("hex");
  const saved = await saveFile(null, "payment_proof", file);
  try {
    await transaction(async (q) => {
      await q("SELECT id FROM orders WHERE id = $1 FOR UPDATE", [before.id]);
      const now = (await q<Row>(`SELECT ${COLS} FROM orders o JOIN upi_payments u ON u.order_id = o.id WHERE o.id = $1`, [before.id]))[0];
      if (!now || !mayStillSend(now)) refuse(now ?? before);
      await q("INSERT INTO upi_proofs (id, order_id, file_id, image_hash, reference) VALUES ($1,$2,$3,$4,$5)", [newId("upf"), before.id, saved.id, hash, reference]);
      await q("UPDATE upi_payments SET status = 'submitted', updated_at = now() WHERE order_id = $1", [before.id]);
      await audit({ type: "customer", id: sha256(customerId).slice(0, 12) }, "upi.proof_sent", { detail: { orderId: before.id, number: before.number, amount: before.amount, reference } }, q);
    });
  } catch (err) {
    await dropFile(saved.id).catch(() => {});
    throw err;
  }
  await emailTeamUpiToCheck(before.id);
}

/** For the admin's order page: every screenshot, newest first, and where else it was used. Null when not paid this way. */
export async function upiForAdmin(orderId: string): Promise<UpiAdminView | null> {
  const u = await sqlOne<{ status: UpiStatus; amount: number; hold_until: Date }>("SELECT status, amount, hold_until FROM upi_payments WHERE order_id = $1", [orderId]);
  if (!u) return null;
  const proofs = await sql<{
    id: string; file_id: string; reference: string | null; submitted_at: Date; decision: "approved" | "rejected" | null; reason: string | null; decided_by: string | null; decided_at: Date | null;
    also: { orderId: string; number: string; what: "picture" | "reference" }[] | null;
  }>(
    `SELECT p.id, p.file_id, p.reference, p.submitted_at, p.decision, p.reason, p.decided_by, p.decided_at,
            (SELECT json_agg(json_build_object('orderId', d.order_id, 'number', d.number, 'what', d.what) ORDER BY d.number)
               FROM (SELECT DISTINCT x.order_id, o.number, CASE WHEN x.reference = p.reference THEN 'reference' ELSE 'picture' END AS what
                       FROM upi_proofs x JOIN orders o ON o.id = x.order_id
                      WHERE x.order_id <> p.order_id AND (x.image_hash = p.image_hash OR x.reference = p.reference)) d) AS also
       FROM upi_proofs p WHERE p.order_id = $1 ORDER BY p.submitted_at DESC, p.id`,
    [orderId],
  );
  return {
    status: u.status,
    amount: u.amount,
    holdUntil: iso(u.hold_until),
    proofs: proofs.map((p) => ({
      id: p.id, imageUrl: proofHref(p.file_id), reference: p.reference, submittedAt: iso(p.submitted_at), decision: p.decision, reason: p.reason,
      decidedBy: p.decided_by, decidedAt: p.decided_at && iso(p.decided_at), alsoOn: p.also ?? [],
    })),
  };
}

export type UpiDecision = { proofId: string } & ({ approve: true } | { approve: false; reason: string });

/**
 * The team's answer to one screenshot. Approved: the order is paid and confirmed, its sellers are told and the
 * customer gets the usual messages. When the order was cancelled meanwhile it stays cancelled, and the money
 * appears on Admin → Refunds. Turned down: the customer sees why and has a day to send another.
 */
export async function decideUpiProof(actor: string, orderId: string, d: UpiDecision, ip: string | null = null): Promise<{ confirmed: boolean }> {
  const by = { type: "admin" as const, id: actor };
  const confirmed = await transaction(async (q) => {
    const o = (
      await q<{ number: string; status: string; amount: number; total: number }>(
        "SELECT o.number, o.status, o.total, u.amount FROM orders o JOIN upi_payments u ON u.order_id = o.id WHERE o.id = $1 FOR UPDATE OF o",
        [orderId],
      )
    )[0];
    if (!o) throw new ApiError(404, "not_found", "Order not found.");
    const done = await q("UPDATE upi_proofs SET decision = $3, reason = $4, decided_by = $5, decided_at = now() WHERE id = $1 AND order_id = $2 AND decision IS NULL RETURNING id", [
      d.proofId, orderId, d.approve ? "approved" : "rejected", d.approve ? null : d.reason, actor,
    ]);
    if (!done[0]) throw new ApiError(409, "already_decided", "This screenshot was already dealt with. Load the page again.");
    const detail = { orderId, number: o.number, proofId: d.proofId, amount: o.amount };

    if (!d.approve) {
      await q("UPDATE upi_payments SET status = 'rejected', hold_until = now() + make_interval(hours => $2), updated_at = now() WHERE order_id = $1", [orderId, UPI_HOLD_HOURS]);
      await audit(by, "upi.rejected", { detail: { ...detail, reason: d.reason }, ip }, q);
      return false;
    }

    await q("UPDATE upi_payments SET status = 'approved', updated_at = now() WHERE order_id = $1", [orderId]);
    await q(
      `INSERT INTO payments (id, order_id, provider, razorpay_order_id, amount_paise, currency, status, method, verified_via, paid_at)
       VALUES ($1, $2, 'upi', $3, $4, 'INR', 'paid', 'upi', 'team', now())`,
      [newId("pmt"), orderId, `upi_${orderId}`, rupeesToPaise(o.amount)],
    );
    const open = o.status === "placed";
    await q(`UPDATE orders SET payment_status = 'paid', paid_at = now(), updated_at = now()${open ? ", status = 'confirmed'" : ""} WHERE id = $1`, [orderId]);
    if (open) await giveReceipt(q, orderId);
    await audit(by, open ? "upi.approved" : "upi.approved_after_cancel", { detail, ip }, q);
    return open;
  });
  if (confirmed) {
    try {
      await notifySellersOfOrder(orderId);
      await onOrderConfirmed(orderId, "online_paid");
    } catch (err) {
      console.error("[upi] after-approval step failed", err instanceof Error ? err.message : err);
    }
  }
  return { confirmed };
}

/** How many screenshots wait for the team. */
export async function upiToCheckCount(): Promise<number> {
  return (await sqlOne<{ n: number }>("SELECT count(*)::int AS n FROM upi_payments WHERE status = 'submitted'"))?.n ?? 0;
}

/** Whose screenshot a file is, for the route that decides who may see it. */
export async function proofOwners(fileId: string): Promise<{ customerId: string | null; approved: boolean; house: boolean; vendors: string[] } | null> {
  const r = await sqlOne<{ customer_id: string | null; approved: boolean; house: boolean; vendors: string[] | null }>(
    `SELECT o.customer_id, COALESCE(p.decision = 'approved', false) AS approved,
            EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.product_kind = 'house') AS house,
            (SELECT array_agg(vo.vendor_id) FROM vendor_orders vo WHERE vo.order_id = o.id) AS vendors
       FROM upi_proofs p JOIN orders o ON o.id = p.order_id WHERE p.file_id = $1`,
    [fileId],
  );
  return r && { customerId: r.customer_id, approved: r.approved, house: r.house, vendors: r.vendors ?? [] };
}
