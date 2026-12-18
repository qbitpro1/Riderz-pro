import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import { listProducts } from "@/lib/server/vendor-catalogue";
import { PricingTable } from "@/components/vendor/dashboard/PricingTable";
import { isOfflineOnly } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, "/vendor/dashboard/pricing");
  const products = (await listProducts(vendor.id, {})).filter((p) => p.status !== "archived");
  return <PricingTable initial={products} readOnly={vendor.status === "suspended"} offlineOnly={isOfflineOnly(vendor.status)} commissionRate={vendor.commissionRate} />;
}
