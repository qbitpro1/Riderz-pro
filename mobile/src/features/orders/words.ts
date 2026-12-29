import type { Order, OrderPart, OrderStatus, OrderSummary } from "@contract";
import type { Colors } from "@/theme";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function day(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export const ORDER_STATUS: Record<OrderStatus, { text: string; color: keyof Colors }> = {
  placed: { text: "Placed", color: "gold" },
  confirmed: { text: "Confirmed", color: "good" },
  completed: { text: "Delivered", color: "good" },
  cancelled: { text: "Cancelled", color: "danger" },
};

/** An order's status in the list: while it is to be paid by UPI, that comes first. */
export const orderWord = (o: Pick<OrderSummary, "status" | "upi">): { text: string; color: keyof Colors } =>
  o.status === "placed" && o.upi && o.upi !== "approved" ? { text: o.upi === "submitted" ? "Checking payment" : "Payment needed", color: "gold" } : ORDER_STATUS[o.status];

export type Progress = { steps: string[]; /** How many are done. */ done: number; /** Said instead of the steps when it ended another way. */ ended: string | null };

/** Riderzpro's own parcel is never "packed": it goes from confirmed to shipped. */
const OWN = ["new", "accepted", "shipped", "delivered"];
const SELLER = ["new", "accepted", "packed", "shipped", "delivered"];

/** How far one parcel is. A server older than Riderzpro's own shipping step says nothing for its items: they follow the order. */
export function progress(part: OrderPart, order: Pick<Order, "status" | "payment">): Progress {
  if (part.status === null) {
    if (order.status === "cancelled") return { steps: [], done: 0, ended: "Cancelled" };
    const steps = ["Placed", "Confirmed", "Delivered"];
    return { steps, done: { placed: 1, confirmed: 2, completed: 3 }[order.status], ended: null };
  }
  const ended = { cancelled: "Cancelled", return_requested: "Return requested", returned: "Returned" }[part.status];
  if (ended) return { steps: [], done: 0, ended };
  // A status newer than this app counts as "received" rather than breaking the page.
  if (part.key === "house") return { steps: ["Placed", "Confirmed", "Shipped", "Delivered"], done: Math.max(1, OWN.indexOf(part.status) + 1), ended: null };
  return { steps: ["Received", "Confirmed", "Packed", "Shipped", "Delivered"], done: Math.max(1, SELLER.indexOf(part.status) + 1), ended: null };
}

/** Only the app's own order pages: a message must not be able to open anything else. */
export const orderFromLink = (url: unknown): string | null => (typeof url === "string" ? (/^\/orders\/(RZP-[A-Z0-9]{6})$/.exec(url)?.[1] ?? null) : null);
