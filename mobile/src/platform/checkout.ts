import type RazorpayCheckout from "react-native-razorpay";

type Checkout = typeof RazorpayCheckout;

/**
 * Razorpay's native payment screen. Loaded at the moment of paying, so a build without it (Expo Go)
 * still opens, and `null` says it is missing instead of looking like a failed payment.
 */
export function loadCheckout(): Checkout | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require("react-native-razorpay") as { default: Checkout }).default;
  } catch {
    return null;
  }
}
