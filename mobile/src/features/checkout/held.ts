import { useCheckout } from "@/stores/checkout";
import { useMe } from "@/stores/session";

/**
 * The key of this customer's order that still waits for its payment. Sent along when the cart or a coupon
 * is checked, so the last piece isn't called sold out because their own order is holding it.
 */
export function useHeldKey(): string | undefined {
  const me = useMe();
  const attempt = useCheckout((s) => s.attempt);
  return attempt && (attempt.number !== null || attempt.upi !== undefined) && attempt.customerId === me?.id ? attempt.key : undefined;
}
