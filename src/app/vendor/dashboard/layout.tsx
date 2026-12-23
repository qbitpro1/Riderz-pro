import type { Metadata } from "next";
import type { ReactNode } from "react";
import { sqlOne } from "@/lib/db/client";
import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import { AWAITING_PAYMENT_SQL } from "@/lib/server/orders";
import { DashboardShell } from "@/components/vendor/dashboard/DashboardShell";
import { holdMessagesForVendor } from "@/lib/server/vendor-hold";
import { isOfflineOnly, kycHref } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Seller dashboard",
  robots: { index: false, follow: false },
};

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, "/vendor/dashboard");

  const frozen = vendor.status === "suspended";
  const [unread, fresh, hold] = await Promise.all([
    sqlOne<{ n: string }>("SELECT count(*) AS n FROM notifications WHERE vendor_id = $1 AND read_at IS NULL", [vendor.id]),
    vendor.house ? sqlOne<{ n: string }>(`SELECT count(*) AS n FROM orders o WHERE o.status = 'placed' AND NOT ${AWAITING_PAYMENT_SQL} AND EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.product_kind = 'house')`) : sqlOne<{ n: string }>(
      `SELECT count(*) AS n FROM vendor_orders vo JOIN orders o ON o.id = vo.order_id
        WHERE vo.vendor_id = $1 AND vo.status = 'new' AND NOT ${AWAITING_PAYMENT_SQL}`,
      [vendor.id],
    ),
    frozen ? holdMessagesForVendor(vendor.id) : Promise.resolve(null),
  ]);

  return (
    <DashboardShell
      storeName={vendor.storeName ?? "Your store"}
      city={vendor.city}
      slug={vendor.slug}
      house={vendor.house}
      tier={vendor.tier}
      status={frozen ? "suspended" : isOfflineOnly(vendor.status) ? "offline" : "approved"}
      kyc={isOfflineOnly(vendor.status) ? { href: kycHref(vendor.status), waiting: vendor.status === "submitted" || vendor.status === "under_review", changes: vendor.status === "changes_requested" } : null}
      unreadNotifications={Number(unread?.n ?? 0)}
      newOrders={Number(fresh?.n ?? 0)}
      holdMessages={hold}
    >
      {children}
    </DashboardShell>
  );
}
