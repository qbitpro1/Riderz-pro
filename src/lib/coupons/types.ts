/**
 * Coupons. Client-safe (checkout, /offers and the admin page use it); the input checks are in
 * ./schemas, the server rules in src/lib/server/coupons.ts.
 *
 * A coupon lowers Riderzpro's own part of an order only: its products and installation (percent or
 * flat), or the delivery charge (free_shipping). Marketplace sellers' items keep their price.
 * Amounts are integer rupees.
 */
export const COUPON_KINDS = ["percent", "flat", "free_shipping"] as const;
export type CouponKind = (typeof COUPON_KINDS)[number];

export const COUPON_KIND_LABELS: Record<CouponKind, string> = {
  percent: "% off",
  flat: "₹ off",
  free_shipping: "Free delivery",
};

/** Codes are stored upper case without spaces: "save 10" → "SAVE10". */
export const normaliseCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** What a coupon gives, in words: "10% off (up to ₹500)", "₹200 off", "Free delivery". */
export function couponOffer(c: { kind: CouponKind; value: number; maxDiscount: number | null }): string {
  const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  if (c.kind === "percent") return `${c.value}% off${c.maxDiscount ? ` (up to ${inr(c.maxDiscount)})` : ""}`;
  if (c.kind === "flat") return `${inr(c.value)} off`;
  return "Free delivery";
}

/** A coupon as shoppers see it on /offers. */
export type PublicCoupon = {
  code: string;
  title: string;
  description: string | null;
  kind: CouponKind;
  value: number;
  maxDiscount: number | null;
  minOrder: number;
  endsAt: string | null;
};

/** A coupon as the admin page sees it. */
export type AdminCoupon = PublicCoupon & {
  id: string;
  startsAt: string | null;
  usageLimit: number | null;
  perCustomer: number;
  public: boolean;
  status: "active" | "paused" | "ended";
  used: number;
  discountGiven: number;
  createdBy: string;
  createdAt: string;
};

/** The answer to "apply this code" at checkout. */
export type CouponQuote = {
  code: string;
  title: string;
  discount: number;
  freeShipping: boolean;
  subtotal: number;
  shipping: number;
  total: number;
};
