import type { VendorOrderStatus } from "@/lib/vendor/types";
import type { OrderItemView } from "@/components/vendor/orders/types";
import type { CodCollection } from "@/lib/payments/cod-collect";
import type { UpiStatus } from "@/lib/payments/upi";
import type { PaymentMethod, PaymentStatus } from "@/lib/payments/types";

export type OrderStatus = "placed" | "confirmed" | "completed" | "cancelled";
export const ORDER_STATUSES: readonly OrderStatus[] = ["placed", "confirmed", "completed", "cancelled"];
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  placed: "Placed",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

export type AdminOrderPart = {
  id: string;
  vendorId: string;
  storeName: string;
  status: VendorOrderStatus;
  subtotal: number;
  commissionRate: number;
  courier: string | null;
  trackingNumber: string | null;
  cancelReason: string | null;
  paidOut: boolean;
  deliveredAt: string | null;
  items: OrderItemView[];
};

export type AdminOrder = {
  id: string;
  number: string;
  status: OrderStatus;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  address: string;
  city: string;
  state: string;
  pincode: string;
  notes: string | null;
  subtotal: number;
  shipping: number;
  discount: number;
  couponCode: string | null;
  /** How Riderzpro's own items travel; it says nothing when there are none. */
  own: import("@/lib/orders/own-part").OwnPart;
  bill: "invoice" | "receipt";
  total: number;
  channel: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  /** Set when it is paid by scanning our UPI code (upi.ts). */
  upi: UpiStatus | null;
  paidAt: string | null;
  createdAt: string;
  parts: AdminOrderPart[];
  /** Cash on delivery: what each parcel collects; null for other orders and cancelled ones. */
  codCollect: CodCollection | null;
  /** Items the house sells directly (not tied to a seller). */
  houseItems: OrderItemView[];
};
