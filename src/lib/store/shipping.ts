/** Every in-stock order, ours or a seller's, leaves within this many hours (owner, 21 Dec 2026). */
export const DISPATCH_HOURS = 24;
export const DISPATCH_PROMISE = `Dispatched within ${DISPATCH_HOURS} hours`;

/** Flat shipping fee in rupees, charged below the free-shipping threshold. */
export const SHIPPING_FEE = 149;
/** Orders with a subtotal at or above this ship free. */
export const FREE_SHIPPING_OVER = 2000;

/** Shipping charged for a cart with the given product subtotal. */
export function shippingFor(subtotal: number): number {
  return subtotal >= FREE_SHIPPING_OVER ? 0 : SHIPPING_FEE;
}
