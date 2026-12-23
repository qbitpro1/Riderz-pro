/**
 * The order receipt: what a customer gets for an order confirmed while Riderzpro isn't registered for GST
 * (supplier.ts). What was bought and what it cost, with no tax on it. Client-safe.
 */
export type OrderReceipt = {
  number: string;
  placedAt: string;
  from: { name: string; email: string; phone: string };
  buyer: { name: string; phone: string; address: string; city: string; state: string; pincode: string };
  /** `amount` covers the quantity and its installation. `seller`: whose item it is, null for Riderzpro's own. */
  items: { title: string; variant: string | null; qty: number; unitPrice: number; installPrice: number; amount: number; seller: string | null }[];
  subtotal: number;
  delivery: number;
  discount: number;
  couponCode: string | null;
  total: number;
  /** How it was or will be paid, in words. */
  payment: string;
};
