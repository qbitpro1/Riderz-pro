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
 * Phase 4 replaces this with orders priced by the server; an amount never comes from the app there.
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
