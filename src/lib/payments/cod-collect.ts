/**
 * CASH ON DELIVERY: WHO COLLECTS WHAT
 *
 * An order can arrive as several parcels (one per seller, plus Riderzpro's own items). Each parcel
 * collects the cash for its own items. The delivery charge and any coupon belong to Riderzpro's
 * parcel; an order with only seller items adds the delivery charge to its first parcel still going
 * out. Cancelled and returned parts collect nothing, so the amounts always add up to what the
 * customer still owes. Client-safe.
 */

export type CodOrder = { shipping: number; discount: number };
export type CodPart = { id: string; status: string; subtotal: number };

export type CodCollection = {
  /** Rupees to collect per parcel: a seller part's id, or "house" for Riderzpro's own items. */
  byParcel: Record<string, number>;
  /** Rupees the customer pays in all. */
  total: number;
};

const NOT_COLLECTED = new Set(["cancelled", "returned"]);

/** `parts` in the order they were placed; `houseItems` is the total of Riderzpro's own lines (0 = none). */
export function codCollection(order: CodOrder, parts: CodPart[], houseItems: number): CodCollection {
  const byParcel: Record<string, number> = {};
  let charge = order.shipping;
  if (houseItems > 0) {
    byParcel.house = Math.max(0, houseItems - order.discount) + charge;
    charge = 0;
  }
  for (const p of parts) {
    if (NOT_COLLECTED.has(p.status)) {
      byParcel[p.id] = 0;
      continue;
    }
    byParcel[p.id] = p.subtotal + charge;
    charge = 0;
  }
  return { byParcel, total: Object.values(byParcel).reduce((n, v) => n + v, 0) };
}
