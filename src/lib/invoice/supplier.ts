import { SITE } from "@/lib/data/site";
import { gstinProblem } from "@/lib/vendor/validators";
import { stateForCode, type InvoiceSupplier } from "./gst";

const env = (k: string) => (process.env[k] ?? "").trim();

/**
 * IS RIDERZPRO REGISTERED FOR GST? THE ONE PLACE THAT DECIDES IT (server only)
 *
 * It is once INVOICE_LEGAL_NAME, INVOICE_GSTIN and INVOICE_ADDRESS are all set on the server and the GSTIN
 * is a valid one. Until then, which may be for long, customers get an order receipt (receipt.ts) and nothing
 * Riderzpro shows or charges mentions GST. From then on, orders confirmed get a tax invoice; earlier ones
 * keep their receipt (orders.receipt_at). A change needs a restart. Client components ask useGst(), the app
 * asks its config; both get their answer from here. Sellers' own GST details are theirs and don't follow this.
 */
export const gstRegistered = (): boolean => invoiceSupplier() !== null;

/** What an order's customer gets, by orders.receipt_at. */
export const billFor = (receiptAt: Date | string | null): "invoice" | "receipt" => (receiptAt || !gstRegistered() ? "receipt" : "invoice");

/** The registered business that issues tax invoices, or null while it isn't registered. */
export function invoiceSupplier(): InvoiceSupplier | null {
  const legalName = env("INVOICE_LEGAL_NAME");
  const gstin = env("INVOICE_GSTIN").toUpperCase();
  const address = env("INVOICE_ADDRESS");
  const state = stateForCode(gstin.slice(0, 2));
  if (!legalName || !address || !state || gstinProblem(gstin)) return null;
  return { legalName, tradeName: SITE.name, gstin, address, stateCode: gstin.slice(0, 2), state, email: SITE.email, phone: SITE.phone };
}
