import type { Metadata } from "next";
import { CAN_RUN_SHOP, vendorPage } from "@/lib/server/session";
import { storeSettings } from "@/lib/server/store-sales";
import { fullSalesmanFor } from "@/lib/server/assistant/store";
import { onlinePaymentsEnabled } from "@/lib/server/payments";
import { StoreSettingsForm } from "@/components/vendor/store-settings/StoreSettingsForm";
import { OfflineStoreNav } from "@/components/vendor/store-settings/OfflineStoreNav";
import { isOfflineOnly } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Offline Store settings", robots: { index: false } };

export default async function StoreScreenSettingsPage() {
  const vendor = await vendorPage(CAN_RUN_SHOP, "/vendor/dashboard/store-screen");
  const settings = await storeSettings(vendor.id);
  return (
    <>
      <h1 className="display-3">OFFLINE STORE</h1>
      <p className="mt-2 max-w-2xl text-sm text-ash">Sell from the screen in your shop: your products and categories, Salesman AI, special prices and how customers pay.</p>
      <OfflineStoreNav current="settings" slug={vendor.slug} />
      <p className="mt-3 max-w-2xl text-xs text-dim">Products show on your screen within seconds of saving them, if they have stock. No Riderzpro review is needed for your own shop screen{isOfflineOnly(vendor.status) ? "." : "; the Riderzpro website shows them after review."}</p>
      <StoreSettingsForm initial={settings} fullAi={fullSalesmanFor(vendor.slug)} onlineAvailable={onlinePaymentsEnabled()} counterOnly={isOfflineOnly(vendor.status)} />
    </>
  );
}
