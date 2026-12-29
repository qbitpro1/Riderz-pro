import type { OrderItemView } from "./types";

/**
 * GST tax-invoice maths. Prices are GST-inclusive, so tax = amount x rate / (100 + rate).
 * Within one state the tax is CGST and SGST, half each and always the same; across states it is IGST.
 * Each tax is rounded to whole rupees and the taxable value is the rest, so a line always adds up to its amount.
 */
export type InvoiceLine = {
  title: string;
  variant: string | null;
  hsn: string | null;
  qty: number;
  /** GST-inclusive unit price. */
  rate: number;
  gstRate: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  amount: number;
};

export function splitTax(amount: number, gstRate: number, intraState: boolean) {
  const tax = (amount * gstRate) / (100 + gstRate);
  const half = intraState ? Math.round(tax / 2) : 0;
  const igst = intraState ? 0 : Math.round(tax);
  return { taxable: amount - 2 * half - igst, cgst: half, sgst: half, igst };
}

export function invoiceLines(items: OrderItemView[], opts: { gstExempt: boolean; intraState: boolean }): InvoiceLine[] {
  return items.map((i) => {
    const amount = i.unitPrice * i.qty;
    const gstRate = opts.gstExempt ? 0 : (i.gstRate ?? 18);
    return {
      title: i.title,
      variant: i.variant,
      hsn: i.hsn ?? null,
      qty: i.qty,
      rate: i.unitPrice,
      gstRate,
      ...splitTax(amount, gstRate, opts.intraState),
      amount,
    };
  });
}

export const sameState = (a: string | undefined, b: string | undefined) =>
  Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());
