import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BillView, isBill } from "@/components/invoice/BillView";
import { InvoiceFrame } from "@/components/invoice/CustomerInvoice";
import { adminInvoiceFor } from "@/lib/server/customer-invoice";
import { adminPage } from "@/lib/server/admin-auth";
import { adminSellerBill } from "@/lib/server/seller-bills";

export const metadata: Metadata = { title: "Bill", robots: { index: false, follow: false, nocache: true } };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ part?: string | string[] }> };

/** [id] is an order id. The bill the customer gets, from confirmation on: Riderzpro's, or with ?part= that seller's (orders.view role). */
export default async function AdminOrderInvoicePage({ params, searchParams }: Props) {
  await adminPage("orders.view", "/admin/orders");
  const id = (await params).id;
  const { part } = await searchParams;
  const found = !/^[a-z]+_[A-Za-z0-9_-]{1,64}$/.test(id) ? null : part === undefined ? await adminInvoiceFor(id) : await adminSellerBill(id, String(part));
  if (!found) notFound();

  return (
    <InvoiceFrame back={`/admin/orders/${encodeURIComponent(id)}`} backLabel="Back to order" printable={isBill(found)}>
      <BillView bill={found} reader="admin" />
    </InvoiceFrame>
  );
}
