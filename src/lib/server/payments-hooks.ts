import "server-only";

import { emailTeamNewOrder, onOrderConfirmedMessages } from "./order-emails";

/**
 * ORDER LIFECYCLE HOOKS
 *
 * Called after the database work has committed, so nothing here can undo an order or a payment.
 * Callers already catch and log errors, but keep each hook fast and never let it throw.
 *
 * `onOrderConfirmed` fires exactly once per order:
 *   "online_paid" the online payment was confirmed (checkout verify, webhook or reconcile)
 *
 * A paid online order gets its GST invoice, confirmation email and SMS here (order-emails.ts), and
 * the team its "new order" email. Cash-on-delivery orders (and old WhatsApp ones) send the customer's
 * messages when an admin confirms them (orders.ts adminChangeOrderStatus).
 */
export type OrderConfirmedReason = "online_paid";

export async function onOrderConfirmed(orderId: string, reason: OrderConfirmedReason): Promise<void> {
  if (reason === "online_paid") {
    await onOrderConfirmedMessages(orderId);
    await emailTeamNewOrder(orderId);
  }
}
