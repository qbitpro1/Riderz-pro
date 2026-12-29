/**
 * Customer account shapes shared by the account pages and the API that feeds them.
 * Types and plain helpers only — safe for client components.
 */
import type { VendorOrderStatus } from "@/lib/vendor/types";
import type { OrderStatus } from "@/components/admin/orders/types";
import type { TicketTopic } from "./topics";

export type SavedCar = { brandSlug: string; modelSlug: string; variant: string; year: number; label: string };

/** The signed-in customer, as the browser sees them. */
export type CustomerSelf = {
  id: string;
  name: string | null;
  mobile: string | null;
  email: string | null;
  mobileVerified: boolean;
  emailVerified: boolean;
  /** Has a password as well as (or instead of) codes and Google. */
  hasPassword: boolean;
  car: SavedCar | null;
};

export type AddressView = {
  id: string;
  label: string;
  name: string;
  mobile: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
};
export const ADDRESS_MAX = 10;

export type AccountOrderItem = {
  id: string;
  title: string;
  variant: string | null;
  qty: number;
  unitPrice: number;
  installPrice: number;
  lineTotal: number;
  /** Product page, when the product is still on the site. */
  href: string | null;
  /** The cart line that orders it again, options included; null when it is no longer on the site. */
  lineId: string | null;
};

/** One shipment of an order: a seller's part, or the items Riderzpro sends itself. */
export type AccountOrderPart = {
  key: string;
  seller: string;
  /** How far this parcel is. Riderzpro's own (key "house") is never "packed". */
  status: VendorOrderStatus | null;
  courier: string | null;
  trackingNumber: string | null;
  /** The courier's own tracking page, when staff gave one. */
  trackingUrl?: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  items: AccountOrderItem[];
  /** A Riderzpro rider delivering this shipment (Delhi NCR). `code` is shown while it is on its way. */
  rider: { firstName: string; vehicle: string; status: "offered" | "accepted" | "picked_up" | "delivered" | "declined" | "cancelled"; code: string | null } | null;
};

export type AccountOrderSummary = {
  number: string;
  status: OrderStatus;
  createdAt: string;
  total: number;
  itemCount: number;
  firstItem: string;
  /** Placed, to be paid by UPI, and not paid yet: where its payment stands. */
  upi?: "waiting" | "submitted" | "rejected" | "approved";
};

export type AccountOrder = AccountOrderSummary & {
  subtotal: number;
  shipping: number;
  /** Coupon discount (integer rupees) and its code; 0 / null without one. */
  discount: number;
  couponCode: string | null;
  name: string;
  phone: string;
  email: string | null;
  address: string;
  city: string;
  state: string;
  pincode: string;
  notes: string | null;
  /** What the customer gets for it: an order confirmed before Riderzpro registered for GST has a receipt. */
  bill: "invoice" | "receipt";
  parts: AccountOrderPart[];
};

export type TicketView = {
  id: string;
  topic: TicketTopic;
  orderNumber: string | null;
  body: string;
  status: "open" | "answered" | "closed";
  reply: string | null;
  repliedAt: string | null;
  createdAt: string;
};

/** "98•••••210" / "as•••@gmail.com" — enough to recognise, not enough to copy. */
export function maskContact(value: string): string {
  if (value.includes("@")) {
    const [user, domain] = value.split("@");
    return `${user.slice(0, 2)}•••@${domain}`;
  }
  return `${value.slice(0, 2)}••••••${value.slice(-2)}`;
}

/** Where to go after signing in: a page on this site only, never the API or another site. */
export function safeNext(next: string | null | undefined): string {
  // Read the way a browser reads it: it drops tabs and line breaks, and works out "/x/../".
  const base = "http://site.invalid";
  if (!next?.startsWith("/") || !URL.canParse(next, base)) return "/account";
  const url = new URL(next, base);
  const path = url.pathname;
  if (url.origin !== base || path.startsWith("//") || /^\/api(\/|$)/.test(path) || path.startsWith("/account/sign-in")) return "/account";
  return path + url.search + url.hash;
}

/** The sign-in page, saying what went wrong with Google and still going to `next` afterwards. */
export function signInAgain(error: string, next?: string | null): string {
  const to = safeNext(next);
  return `/account/sign-in?error=${error}${to === "/account" ? "" : `&next=${encodeURIComponent(to)}`}`;
}

/** What a shopper sees for each stage (worded for them, not the seller). */
export const PART_STATUS_LABELS: Record<VendorOrderStatus, string> = {
  new: "Order received",
  accepted: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  return_requested: "Return requested",
  returned: "Returned",
};

export const ORDER_STATUS_TEXT: Record<OrderStatus, string> = {
  placed: "Placed",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** The steps shown as a progress line for one parcel. Riderzpro's own goes straight from confirmed to shipped. */
export const partSteps = (key: string): VendorOrderStatus[] => (key === "house" ? ["new", "accepted", "shipped", "delivered"] : ["new", "accepted", "packed", "shipped", "delivered"]);

/** "17 Oct 2026" */
export const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
