import { ORDER_NUMBER } from "@/lib/orders/number";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BillView, isBill } from "@/components/invoice/BillView";
import { InvoiceFrame } from "@/components/invoice/CustomerInvoice";
import { customerInvoiceFor } from "@/lib/server/customer-invoice";
import { customerPage } from "@/lib/server/customers";
import { customerSellerBill } from "@/lib/server/seller-bills";

export const metadata: Metadata = { title: "Bill", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ number: string }>; searchParams: Promise<{ part?: string | string[] }> };

/** A bill of one of the customer's own orders, once delivered: Riderzpro's, or with ?part= that seller's. */
export default async function OrderInvoicePage({ params, searchParams }: Props) {
  const number = (await params).number.toUpperCase();
  const { part } = await searchParams;
  const me = await customerPage(`/account/orders/${encodeURIComponent(number)}/invoice${typeof part === "string" ? `?part=${encodeURIComponent(part)}` : ""}`);
  const found = !ORDER_NUMBER.test(number) ? null : part === undefined ? await customerInvoiceFor(me.id, number) : await customerSellerBill(me.id, number, String(part));
  if (!found) notFound();

  return (
    <InvoiceFrame back={`/account/orders/${encodeURIComponent(number)}`} backLabel="Back to order" printable={isBill(found)}>
      <BillView bill={found} reader="customer" />
    </InvoiceFrame>
  );
}
