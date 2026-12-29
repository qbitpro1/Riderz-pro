import type { PaymentStart, PlacedOrder } from "@contract";
import { api, ApiFailure } from "@/api/client";
import { payWithRazorpay } from "@/lib/razorpay";
import { useCart } from "@/stores/cart";
import { newKey, useCheckout, type Attempt, type OrderBody } from "@/stores/checkout";

/**
 * PLACING AN ORDER
 *
 * One press is one order. The press gets a key, is written to the phone, and only then sent. As long as we
 * don't know how it ended, pressing again sends the same key, and the server answers with the same order.
 * An order to be paid by UPI keeps the cart and its key until the screenshot is sent, so coming back finds
 * that order instead of an empty cart or a second order.
 * Nothing here decides a price: the server refuses if its total isn't the one the shopper saw.
 */

export type Outcome =
  /** `upi`: placed, and now to be paid by UPI on the order's own page. */
  | { state: "placed"; number: string; total: number; paid: boolean; upi: boolean }
  /** The order is held for them, unpaid. `sure` false: money may have moved and we are still finding out. */
  | { state: "unpaid"; number: string; total: number; message: string; sure: boolean }
  /** No answer. Pressing again is safe. */
  | { state: "unknown"; message: string }
  | { state: "refused"; code: string; message: string; fields: Record<string, string> };

const sameBody = (a: OrderBody, b: OrderBody) => JSON.stringify(a) === JSON.stringify(b);

/** Codes after which this key is finished: the press ended without an order, or its order is gone. */
const KEEP = new Set(["in_progress", "rate_limited", "signed_out"]);

function done(): void {
  useCheckout.getState().setAttempt(null);
  useCheckout.getState().setCoupon(null);
  useCart.getState().clear();
}

type Known = { number: string; total: number; status: string; paid: boolean; upi?: true };

/**
 * An earlier press with another cart, address or way to pay: did it become an order after all? If it did
 * and was never paid, the server cancels it (after asking Razorpay), so it doesn't hold the stock and the
 * coupon this order needs. A cash order, a paid one and one to be paid by UPI stand.
 */
async function settleEarlier(a: Attempt): Promise<Known | null> {
  // The shopper was told that ordering again cancels the order waiting for UPI (WaitingOrder in checkout.tsx).
  const { order } = await api<{ order: Known | null }>(a.upi ? "/orders?upi=1" : "/orders", { method: "DELETE", once: a.key });
  return order;
}

export async function placeOrder(body: OrderBody, customerId: string, shopper: { name: string; mobile: string; email?: string }): Promise<Outcome> {
  const { attempt, setAttempt } = useCheckout.getState();
  let key = newKey();
  if (attempt && attempt.customerId === customerId) {
    if (sameBody(attempt.body, body)) key = attempt.key;
    else {
      try {
        const o = await settleEarlier(attempt);
        if (!attempt.upi && o && o.status !== "cancelled") {
          const upi = o.upi === true && !o.paid;
          // An order waiting for UPI isn't made from the cart of now, so that one stays.
          if (upi) setAttempt(null);
          else done();
          return { state: "placed", number: o.number, total: o.total, paid: o.paid, upi };
        }
      } catch (err) {
        return failed(err);
      }
    }
  }
  setAttempt({ key, customerId, body, number: null });

  let placed: PlacedOrder;
  try {
    placed = await api<PlacedOrder>("/orders", { method: "POST", body, once: key });
  } catch (err) {
    const f = failed(err);
    if (f.state === "refused" && !KEEP.has(f.code)) setAttempt(null);
    return f;
  }
  const { number, total } = placed.order;
  if (!placed.payment) {
    const upi = placed.upi === true && !placed.paid;
    if (upi) setAttempt({ key, customerId, body, number: null, upi: { number, total, lines: body.lines.map(({ id, qty }) => ({ id, qty })) } });
    else done();
    return { state: "placed", number, total, paid: placed.paid, upi };
  }
  setAttempt({ key, customerId, body, number });
  return pay(number, total, placed.payment, shopper);
}

function failed(err: unknown): Extract<Outcome, { state: "unknown" | "refused" }> {
  if (err instanceof ApiFailure && err.kind === "refused") return { state: "refused", code: err.code, message: err.message, fields: err.fields };
  const maintenance = err instanceof ApiFailure && err.kind === "maintenance";
  return {
    state: "unknown",
    message: maintenance ? "Riderzpro will be back in a few minutes. Press again then: you won't be charged or ordered twice." : "We couldn't reach Riderzpro. Press again: it's still one order, never two.",
  };
}

async function pay(number: string, total: number, start: PaymentStart, shopper: { name: string; mobile: string; email?: string }): Promise<Outcome> {
  const paid = await payWithRazorpay(start, number, shopper);
  if (paid.state === "paid") {
    if (await confirmPayment(paid.proof, number)) {
      done();
      return { state: "placed", number, total, paid: true, upi: false };
    }
    return { state: "unpaid", number, total, sure: false, message: "Your payment went through, and we're confirming it. Don't pay again: check in a moment." };
  }
  // Some UPI apps report "cancelled" although the money left. The server knows from Razorpay itself.
  if (await isPaid(number)) {
    done();
    return { state: "placed", number, total, paid: true, upi: false };
  }
  const message = paid.state === "cancelled" ? "You closed the payment before it finished. Nothing was charged." : paid.state === "failed" ? paid.message : "This version of the app can't take online payments yet. Choose cash on delivery.";
  return { state: "unpaid", number, total, sure: true, message };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Reports the payment to the server, which checks Razorpay's signature. Tries again: the money has moved already. */
async function confirmPayment(proof: Record<string, string>, number: string): Promise<boolean> {
  for (const pause of [0, 1500, 4000]) {
    await wait(pause);
    try {
      await api("/payments/verify", { method: "POST", body: proof });
      return true;
    } catch (err) {
      if (err instanceof ApiFailure && err.kind === "refused") break;
    }
  }
  return isPaid(number);
}

export async function isPaid(number: string): Promise<boolean> {
  try {
    const { order } = await api<{ order: { payment: { status: string } | null } }>(`/me/orders/${number}`);
    return order.payment?.status === "paid";
  } catch {
    return false;
  }
}

/** When the app opens again: did the payment it was closed during go through after all? */
export async function checkLastPayment(): Promise<string | null> {
  const { attempt } = useCheckout.getState();
  if (!attempt?.number || !(await isPaid(attempt.number))) return null;
  done();
  return attempt.number;
}

/** The screenshot for this order is in: only now is what was ordered taken out of the cart. */
export function upiSent(number: string): void {
  const { attempt, setAttempt, setCoupon } = useCheckout.getState();
  if (attempt?.upi?.number !== number) return;
  useCart.getState().take(attempt.upi.lines);
  setAttempt(null);
  setCoupon(null);
}

/** Before offering the waiting order again: it may have been paid on another device, or run out. */
export async function checkWaitingUpi(): Promise<void> {
  const before = useCheckout.getState().attempt;
  if (!before?.upi) return;
  try {
    const { order } = await api<{ order: { status: string; upiPayment?: { status: string } | null } }>(`/me/orders/${before.upi.number}`);
    const u = order.upiPayment?.status;
    if (order.status === "placed" && (u === "waiting" || u === "rejected")) return;
    if (order.status !== "cancelled") return upiSent(before.upi.number);
  } catch (err) {
    if (!(err instanceof ApiFailure) || err.status !== 404) return;
  }
  if (useCheckout.getState().attempt?.key === before.key) useCheckout.getState().setAttempt(null);
}
