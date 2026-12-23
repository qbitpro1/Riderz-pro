import type { Metadata } from "next";
import { OrdersBoard } from "@/components/vendor/orders/OrdersBoard";
import { HouseOrders } from "@/components/vendor/house/HouseOrders";
import { houseOrders } from "@/lib/server/house-store";
import { listVendorOrders } from "@/lib/server/orders";
import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import { isOfflineOnly, isShopOpen } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Orders", robots: { index: false, follow: false } };

export default async function VendorOrdersPage() {
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, "/vendor/dashboard/orders");
  if (vendor.house) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="display-3">ORDERS</h1>
          <p className="mt-2 max-w-2xl text-sm text-ash">Orders with Riderzpro&apos;s own products. Confirm each one: that sends the customer their confirmation. Mark it shipped when it leaves and delivered when it has arrived.</p>
        </div>
        <HouseOrders initial={await houseOrders()} />
      </div>
    );
  }
  const offlineOnly = isOfflineOnly(vendor.status);
  const orders = await listVendorOrders(vendor.id);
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
      {vendor.status === "suspended" && (
        <p className="card border-gold/30 p-4 text-sm text-gold">Your store is suspended, so orders are read-only for now.</p>
      )}
      <OrdersBoard orders={orders} canAct={isShopOpen(vendor.status)} offlineOnly={offlineOnly} />
    </div>
  );
}
