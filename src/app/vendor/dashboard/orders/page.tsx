import type { Metadata } from "next";
import Link from "next/link";
import { OrdersBoard } from "@/components/vendor/orders/OrdersBoard";
import { HouseOrders } from "@/components/vendor/house/HouseOrders";
import { houseOrders } from "@/lib/server/house-store";
import { WaitingOrders } from "@/components/vendor/orders/WaitingOrders";
import { listVendorOrders, ordersWaitingForApproval } from "@/lib/server/orders";
import { missingForInvoice } from "@/lib/server/seller-bills";
import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import { isOfflineOnly, isShopOpen } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Orders", robots: { index: false, follow: false } };

export default async function VendorOrdersPage() {
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, "/vendor/dashboard/orders");
  if (vendor.house) {
    const [waiting, orders] = await Promise.all([ordersWaitingForApproval(null), houseOrders()]);
    return (
      <div className="space-y-6">
        <div>
          <h1 className="display-3">ORDERS</h1>
          <p className="mt-2 max-w-2xl text-sm text-ash">Orders with Riderzpro&apos;s own products. Confirm each one: that sends the customer their confirmation. Mark it shipped when it leaves and delivered when it has arrived.</p>
        </div>
        <WaitingOrders orders={waiting} approveAt="/admin/orders?upi=1" />
        <HouseOrders initial={orders} />
      </div>
    );
  }
  const offlineOnly = isOfflineOnly(vendor.status);
  const [orders, waiting] = await Promise.all([listVendorOrders(vendor.id), ordersWaitingForApproval(vendor.id)]);
  const { tax, shipping } = vendor.onboarding;
  const missing = !offlineOnly && tax && !tax.gstExempt ? missingForInvoice(tax, shipping?.pickup) : [];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="display-3">ORDERS</h1>
        <p className="mt-2 max-w-2xl text-sm text-ash">
          {offlineOnly
            ? "Orders from your Offline Store screen. Take the payment at your counter, then hand over the items."
            : "Accept, pack and ship each order. Add the courier and tracking number when it leaves your shop; the order is settled to you after delivery."}
        </p>
      </div>
      {missing.length > 0 && (
        <p className="card border-gold/30 p-4 text-sm text-gold">
          We can&apos;t make your GST bills yet: we need {missing.join(" and ")}. <Link href="/vendor/dashboard/support" className="underline underline-offset-4">Send it to us from Support</Link>.
        </p>
      )}
      {vendor.status === "suspended" && (
        <p className="card border-gold/30 p-4 text-sm text-gold">Your store is suspended, so orders are read-only for now.</p>
      )}
      <WaitingOrders orders={waiting} />
      <OrdersBoard orders={orders} canAct={isShopOpen(vendor.status)} offlineOnly={offlineOnly} />
    </div>
  );
}
