import "server-only";

import { transaction } from "@/lib/db/client";
import { invalidateCatalog, restoreHouseStock } from "./catalog";
import { ApiError } from "./http";
import { restoreStock } from "./orders";
import { audit } from "./vendors";

/**
 * DELETING AN ORDER (Admin → Orders, owner and manager)
 *
 * The order leaves the database for good, and with it the admin's, the seller's and the customer's lists: its items,
 * sellers' parts, payments, screenshots, tracking and notices. What had not reached the customer goes back into stock.
 *
 * Kept: numbered tax invoices, in the invoice register without the order; and one line in the audit log saying who
 * deleted which order number. Refused while somebody is still owed for it, or it is on its way with a rider.
 */
export async function deleteOrder(actor: string, id: string, ip: string): Promise<{ number: string }> {
  const number = await transaction(async (q) => {
    const o = (
      await q<{ number: string; status: string; payment_status: string; total: number; house_delivered_at: Date | null }>(
        "SELECT number, status, payment_status, total, house_delivered_at FROM orders WHERE id = $1 FOR UPDATE",
        [id],
      )
    )[0];
    if (!o) throw new ApiError(404, "not_found", "That order is already gone.");
    const parts = await q<{ id: string; status: string; owed: boolean; store_name: string }>(
      `SELECT vo.id, vo.status, vo.status = 'delivered' AND vo.payout_id IS NULL AND vo.collected_by = 'platform' AS owed, v.store_name
         FROM vendor_orders vo JOIN vendors v ON v.id = vo.vendor_id WHERE vo.order_id = $1 ORDER BY vo.id FOR UPDATE OF vo`,
      [id],
    );
    const owed = parts.find((p) => p.owed);
    if (owed) throw new ApiError(409, "seller_owed", `${owed.store_name} hasn't been paid for this order yet. Record the payout first, then delete it.`);
    const rider = (await q<{ status: string }>("SELECT status FROM rider_jobs WHERE order_id = $1 AND (status = 'picked_up' OR (status = 'delivered' AND payout_id IS NULL AND earning > 0)) ORDER BY status DESC LIMIT 1", [id]))[0];
    if (rider) throw new ApiError(409, "rider", rider.status === "picked_up" ? "A rider is on the way with this order. Finish the delivery first." : "The rider hasn't been paid for this delivery yet. Record the payout first, then delete it.");
    if ((await q("SELECT 1 FROM refunds WHERE order_id = $1 AND status IN ('requested','pending') LIMIT 1", [id]))[0]) {
      throw new ApiError(409, "refund_open", "A refund for this order is still on its way. Delete it once the refund is done.");
    }

    // As when cancelling: only what the customer never received goes back on sale.
    for (const p of parts) if (["new", "accepted", "packed", "shipped"].includes(p.status)) await restoreStock(q, p.id);
    if ((o.status === "placed" || o.status === "confirmed") && !o.house_delivered_at) await restoreHouseStock(q, id);

    const partIds = parts.map((p) => p.id);
    const invoices = [
      ...(await q<{ number: string }>("UPDATE customer_invoices SET order_id = NULL WHERE order_id = $1 RETURNING number", [id])),
      ...(await q<{ number: string }>("UPDATE seller_bills SET vendor_order_id = NULL WHERE vendor_order_id = ANY($1) AND seq IS NOT NULL RETURNING number", [partIds])),
    ].map((i) => i.number);
    await q("DELETE FROM seller_bills WHERE vendor_order_id = ANY($1)", [partIds]); // plain receipts, which have no number in the register

    const files = await q<{ file_id: string }>("DELETE FROM upi_proofs WHERE order_id = $1 RETURNING file_id", [id]);
    await q("DELETE FROM store_offers WHERE used_order_id = $1", [id]); // else a used shop offer would look unused
    await q("DELETE FROM message_log WHERE order_id = $1", [id]);
    await q("DELETE FROM notifications WHERE type = 'order' AND position($1::text in title || ' ' || body) > 0", [o.number]);
    await q("DELETE FROM orders WHERE id = $1", [id]);
    await q("DELETE FROM files WHERE id = ANY($1)", [files.map((f) => f.file_id)]);
    await audit({ type: "admin", id: actor }, "order.delete", { ip, detail: { number: o.number, status: o.status, payment: o.payment_status, total: o.total, ...(invoices.length ? { invoicesKept: invoices } : {}) } }, q);
    return o.number;
  });
  invalidateCatalog();
  return { number };
}
