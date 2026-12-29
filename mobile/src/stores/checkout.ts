import { create } from "zustand";
import { persist } from "zustand/middleware";
import { savedOnPhone } from "./saved";

export type PayBy = "online" | "cod" | "upi";

export type OrderBody = {
  customer: { name: string; mobile: string; email?: string; address: string; city: string; state: string; pincode: string; notes?: string };
  lines: { id: string; qty: number; install: boolean }[];
  paymentMethod: PayBy;
  couponCode?: string;
  expectedTotal: number;
};

/**
 * A press of "Place order" we don't know the end of yet. Written to the phone before anything is sent:
 * if the connection drops or the app is closed, the same press is sent again with the same key, and the
 * server answers with the one order it made.
 */
export type Attempt = { key: string; customerId: string; body: OrderBody; /** Known once the server answered; still unpaid. */ number: string | null; /** Placed, and waiting for its UPI payment: open until the screenshot is sent. */ upi?: WaitingUpi };
export type WaitingUpi = { number: string; total: number; lines: { id: string; qty: number }[] };

type CheckoutState = {
  coupon: string | null;
  attempt: Attempt | null;
  setCoupon: (code: string | null) => void;
  setAttempt: (a: Attempt | null) => void;
};

export const useCheckout = create<CheckoutState>()(
  persist(
    (set) => ({ coupon: null, attempt: null, setCoupon: (coupon) => set({ coupon }), setAttempt: (attempt) => set({ attempt }) }),
    { name: "checkout", version: 1, storage: savedOnPhone(), partialize: ({ coupon, attempt }) => ({ coupon, attempt }) },
  ),
);

/** 24 random characters. Only has to be different each time; it is no secret and opens nothing. */
export function newKey(): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return `${Date.now().toString(36)}-${Array.from({ length: 24 }, () => letters[Math.floor(Math.random() * letters.length)]).join("")}`;
}

/** The address picked for this order, when it isn't the default one. Forgotten when the app closes. */
export const useCheckoutAddress = create<{ id: string | null; pick: (id: string | null) => void }>()((set) => ({ id: null, pick: (id) => set({ id }) }));
