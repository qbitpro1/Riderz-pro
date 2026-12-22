import type { PaymentStart } from "@contract";
import { Platform } from "react-native";
import { loadCheckout } from "@/platform/checkout";

export type PaymentOutcome =
  | { state: "paid"; paymentId: string }
  | { state: "cancelled" }
  | { state: "failed"; message: string }
  /** The payment screen isn't part of this build (web preview, Expo Go). */
  | { state: "unavailable" };

/** Only Razorpay's public test keys. A live key would take real money, so it is refused here. */
export const isTestKey = (key: string) => /^rzp_test_[A-Za-z0-9]{8,40}$/.test(key.trim());

/** Razorpay rejects with { code, description }; code 0 (iOS 2) means the shopper closed the screen. */
export function readFailure(err: unknown): PaymentOutcome {
  const e = (err ?? {}) as { code?: number; description?: string; error?: { reason?: string; description?: string } };
  const detail = typeof e.description === "string" ? e.description : "";
  if (e.error?.reason === "payment_cancelled" || /cancel/i.test(detail) || (e.code === 0 && !e.error) || (Platform.OS === "ios" && e.code === 2)) return { state: "cancelled" };
  return { state: "failed", message: e.error?.description || detail || "The payment didn't go through." };
}

/**
 * Opens Razorpay's own payment screen for ₹1 in test mode, to prove it works inside our build.
 * Real orders use payWithRazorpay below, with an amount only the server decides.
 */
export async function payOneRupeeTest(key: string, theme: string): Promise<PaymentOutcome> {
  if (!isTestKey(key)) throw new Error("Use a test key (rzp_test_…). Live keys are never typed into the app.");
  const checkout = loadCheckout();
  if (!checkout) return { state: "unavailable" };
  try {
    const res = await checkout.open({
      key: key.trim(),
      amount: 100,
      currency: "INR",
      name: "Riderzpro",
      description: "Phase 1 test payment",
      prefill: { name: "Test Buyer", contact: "9999999999", email: "test@example.com" },
      theme: { color: theme },
    });
    return { state: "paid", paymentId: res.razorpay_payment_id };
  } catch (err) {
    return readFailure(err);
  }
}

/** Razorpay's three values, as the server's check wants them. */
export type PaymentProof = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
export type OrderPayment = { state: "paid"; proof: PaymentProof } | Exclude<PaymentOutcome, { state: "paid" }>;

/** Opens Razorpay for an order the server priced. The amount is Razorpay's own, fixed when the server made it. */
export async function payWithRazorpay(p: PaymentStart, number: string, who: { name: string; mobile: string; email?: string }): Promise<OrderPayment> {
  const checkout = loadCheckout();
  if (!checkout) return { state: "unavailable" };
  try {
    const r = await checkout.open({
      key: p.keyId,
      amount: p.amountPaise,
      currency: p.currency,
      order_id: p.razorpayOrderId,
      name: "Riderzpro",
      description: `Order ${number}`,
      prefill: { name: who.name, contact: who.mobile, ...(who.email ? { email: who.email } : {}) },
      theme: { color: "#F03030" },
      timeout: p.timeoutSeconds,
    });
    if (!r.razorpay_signature) return { state: "failed", message: "We couldn't confirm the payment. If money left your account, it comes back by itself." };
    return { state: "paid", proof: { razorpay_order_id: r.razorpay_order_id ?? p.razorpayOrderId, razorpay_payment_id: r.razorpay_payment_id, razorpay_signature: r.razorpay_signature } };
  } catch (err) {
    const f = readFailure(err);
    return f.state === "paid" ? { state: "failed", message: "The payment didn't go through." } : f;
  }
}
