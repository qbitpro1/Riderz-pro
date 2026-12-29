import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BillView, isBill } from "@/components/invoice/BillView";
import { PrintArea } from "@/components/invoice/CustomerInvoice";
import { PrintButton } from "@/components/vendor/orders/PrintButton";
import { fmtDate } from "@/components/vendor/orders/format";
import type { VendorOrderDetail } from "@/components/vendor/orders/types";
import { rupees } from "@/lib/format";
import { houseInvoiceFor } from "@/lib/server/customer-invoice";
import { vendorOrderDetail } from "@/lib/server/orders";
import { vendorSellerBill } from "@/lib/server/seller-bills";
import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import type { VendorSelf } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bill", robots: { index: false, follow: false } };

/**
 * The bill the customer gets, for the seller, from the moment the order is accepted; with it the packing slip.
 * For Riderzpro's own seller [id] is an order and the bill Riderzpro's; for the others it is their part of one.
 */
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, `/vendor/dashboard/orders/${id}/invoice`);
  const [bill, order] = vendor.house ? [await houseInvoiceFor(id), null] : await Promise.all([vendorSellerBill(vendor.id, id), vendorOrderDetail(vendor.id, id)]);
  if (!bill || (!vendor.house && !order)) notFound();
  // Not for a sale handed over in the shop, nor before the seller accepted the order.
  const slip = order && !order.store && !["new", "cancelled"].includes(order.status);

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link href={`/vendor/dashboard/orders${vendor.house ? "" : `/${id}`}`} className="inline-flex min-h-11 items-center gap-1.5 text-xs text-ash hover:text-accent">
          <ArrowLeft size={14} aria-hidden /> {vendor.house ? "All orders" : "Back to order"}
        </Link>
        {(isBill(bill) || slip) && <PrintButton />}
      </div>
      <PrintArea>
        <BillView bill={bill} reader={vendor.house ? "house" : "seller"} />
        {slip && <PackingSlip order={order} vendor={vendor} />}
      </PrintArea>
    </div>
  );
}

function PackingSlip({ order, vendor }: { order: VendorOrderDetail; vendor: VendorSelf }) {
  const pickup = vendor.onboarding.shipping?.pickup;
  const sellerName = vendor.storeName || "Seller";
  return (
    <section aria-labelledby="slip-h" className="page-break card space-y-4 p-5 text-sm md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="slip-h" className="font-display text-xl font-extrabold uppercase">Packing slip</h2>
          <p className="mt-1 text-xs text-ash">Order {order.number}</p>
        </div>
        <p className="text-xs text-dim tnum">{fmtDate(order.createdAt)}</p>
      </header>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="eyebrow mb-2">Ship to</h3>
          <p className="font-semibold">{order.customerName}</p>
          <p className="text-ash">
            {order.address}
            <br />
            {order.city}, {order.state} {order.pincode}
          </p>
          <p className="mt-1 text-xs tnum">+91 {order.customerPhone}</p>
        </div>
        <div>
          <h3 className="eyebrow mb-2">Return address</h3>
          <p className="font-semibold">{sellerName}</p>
          {pickup && (
            <p className="text-ash">
              {pickup.line1}
              {pickup.line2 ? `, ${pickup.line2}` : ""}
              <br />
              {pickup.city}, {pickup.state} {pickup.pincode}
            </p>
          )}
        </div>
      </div>
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-tint/15 uppercase tracking-[0.08em] text-dim">
            <th scope="col" className="py-2 pr-2 font-bold">Item</th>
            <th scope="col" className="py-2 pl-2 text-right font-bold">Qty</th>
            <th scope="col" className="py-2 pl-2 text-right font-bold">Packed</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-tint/8">
          {order.items.map((i) => (
            <tr key={i.id}>
              <td className="py-2 pr-2">
                {i.title}
                {i.variant && <span className="block text-dim">{i.variant}</span>}
              </td>
              <td className="py-2 pl-2 text-right font-bold tnum">{i.qty}</td>
              <td className="py-2 pl-2 text-right">☐</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border border-tint/30 p-3 text-center font-display text-lg font-extrabold uppercase">
        {order.cod && order.codCollect ? `Cash on delivery: collect ${rupees(order.codCollect)}` : "Prepaid: collect no cash"}
      </p>
      {order.notes && <p className="text-xs text-ash">Customer note: {order.notes}</p>}
    </section>
  );
}
