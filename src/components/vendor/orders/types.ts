/**
 * Order shapes shared by the vendor and admin order screens and the API that
 * feeds them. Types only — safe for client components.
 */
import type { VendorOrderStatus } from "@/lib/vendor/types";

export type OrderItemView = {
  id: string;
  productKind: "house" | "vendor";
  productRef: string;
  title: string;
  variant: string | null;
  unitPrice: number;
  installPrice: number;
  qty: number;
  lineTotal: number;
  /** Only filled for marketplace items (invoice). */
  hsn?: string | null;
  gstRate?: number | null;
};

/** One row of a vendor's order list. Never contains another seller's data. */
export type VendorOrderListItem = {
  id: string;
  number: string;
  createdAt: string;
  status: VendorOrderStatus;
  customerName: string;
  city: string;
  state: string;
  pincode: string;
  itemCount: number;
  firstTitle: string;
  subtotal: number;
  courier: string | null;
  trackingNumber: string | null;
  /** Ordered on this seller's Offline Store screen: handed over in the shop, never shipped. */
  shopScreen: boolean;
  /** Cash on delivery: whoever delivers the parcel collects the money. */
  cod: boolean;
  /** Paid by UPI: the screenshot the team approved, and the transaction ID if the customer gave one. */
  upi: { imageUrl: string; reference: string | null } | null;
};

/** An order whose UPI payment the Riderzpro team still has to approve: what a seller may know of it by then. */
export type WaitingOrderView = { number: string; createdAt: string; customerName: string; city: string; state: string; items: { title: string; variant: string | null; qty: number; total: number }[] };

/** What a seller needs to pack and ship one order. */
export type VendorOrderDetail = VendorOrderListItem & {
  customerPhone: string;
  address: string;
  notes: string | null;
  items: OrderItemView[];
  cancelReason: string | null;
  commissionRate: number;
  acceptedAt: string | null;
  packedAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  returnedAt: string | null;
  /** Cash this parcel collects at the door (cod-collect.ts); null when the order isn't cash on delivery. */
  codCollect: number | null;
  /** A Riderzpro rider booked to collect and deliver this order (Delhi NCR), while the job is live. */
  rider: { firstName: string; status: "offered" | "accepted" | "picked_up" } | null;
  /** Set when the customer ordered on this seller's Offline Store screen. */
  store: { pay: "counter" | "online"; paid: boolean } | null;
};

/** Tabs on the vendor orders page. */
export const ORDER_TABS = [
  { id: "new", label: "New", statuses: ["new"] },
  { id: "accepted", label: "Accepted", statuses: ["accepted"] },
  { id: "packed", label: "Packed", statuses: ["packed"] },
  { id: "shipped", label: "Shipped", statuses: ["shipped"] },
  { id: "delivered", label: "Delivered", statuses: ["delivered"] },
  { id: "cancelled", label: "Cancelled & returns", statuses: ["cancelled", "return_requested", "returned"] },
] as const satisfies readonly { id: string; label: string; statuses: readonly VendorOrderStatus[] }[];
export type OrderTabId = (typeof ORDER_TABS)[number]["id"];
