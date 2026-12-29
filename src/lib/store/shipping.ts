/** Every in-stock order, ours or a seller's, leaves within this many hours (owner, 21 Dec 2026). */
export const DISPATCH_HOURS = 24;
export const DISPATCH_PROMISE = `Dispatched within ${DISPATCH_HOURS} hours`;

/**
 * THE DELIVERY CHARGE, set by the owner on Admin → Delivery charge (src/lib/server/site-settings.ts).
 * Server code asks deliveryRule(); client components use useDelivery() (components/cart/DeliveryContext.tsx).
 */
export type DeliveryRule = {
  /** Orders whose products come to this many rupees or more are delivered free. 0: every order. */
  freeOver: number;
  /** Rupees charged below that. */
  fee: number;
};

/** What applies until the owner saves something else. */
export const DEFAULT_DELIVERY: DeliveryRule = { freeOver: 2000, fee: 149 };
export const FREE_OVER_MAX = 1_000_000;
export const DELIVERY_FEE_MAX = 5_000;

const whole = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** The saved setting, or the usual rule when nothing (or something broken) is saved. */
export function readDelivery(v: unknown): DeliveryRule {
  const r = (v ?? {}) as Partial<DeliveryRule>;
  return whole(r.freeOver, 0, FREE_OVER_MAX) && whole(r.fee, 1, DELIVERY_FEE_MAX) ? { freeOver: r.freeOver, fee: r.fee } : DEFAULT_DELIVERY;
}

/** Delivery charged for a cart whose products come to `subtotal`. */
export const shippingFor = (subtotal: number, rule: DeliveryRule): number => (subtotal >= rule.freeOver ? 0 : rule.fee);

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** "Free delivery over ₹2,000", or "Free delivery on every order". */
export const freeDeliveryLine = (r: DeliveryRule): string => (r.freeOver === 0 ? "Free delivery on every order" : `Free delivery over ${inr(r.freeOver)}`);

/** The whole rule in a sentence, for the policy, the FAQ and the assistant. */
export const deliverySentence = (r: DeliveryRule): string =>
  r.freeOver === 0 ? "Standard delivery is free on every order." : `Standard delivery is free on orders of ${inr(r.freeOver)} or more; below that it's a flat ${inr(r.fee)}.`;

/** Stands for deliverySentence() in texts written once (policies.ts, faq.ts); withDelivery() fills it in. */
export const DELIVERY_SENTENCE = "{{delivery sentence}}";

/** The same texts with today's delivery charge in them. */
export const withDelivery = <T>(texts: T, r: DeliveryRule): T => JSON.parse(JSON.stringify(texts).replaceAll(DELIVERY_SENTENCE, deliverySentence(r))) as T;
