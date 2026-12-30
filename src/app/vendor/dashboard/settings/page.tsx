import type { Metadata } from "next";
import SettingsForm from "@/components/vendor/settings/SettingsForm";
import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import { getSettings } from "@/lib/server/vendor-account";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default async function SettingsPage() {
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, "/vendor/dashboard/settings");
  const offlineOnly = vendor.storeOnly;
  const settings = await getSettings(vendor);
  return (
    <>
      <h1 className="display-3">SETTINGS</h1>
      <p className="mt-2 max-w-2xl text-sm text-ash">{vendor.house ? "The store page and its sign-in." : offlineOnly ? "Your shop and its sign-in." : "Your store profile, shipping, payout account and sign-in."}</p>
      <SettingsForm initial={settings} shop={offlineOnly} />
    </>
  );
}
