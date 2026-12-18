import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import { listProducts } from "@/lib/server/vendor-catalogue";
import { InventoryTable } from "@/components/vendor/dashboard/InventoryTable";
import { isOfflineOnly } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, "/vendor/dashboard/inventory");
  const products = (await listProducts(vendor.id, {})).filter((p) => p.status !== "archived");
  return <InventoryTable initial={products} readOnly={vendor.status === "suspended"} offlineOnly={isOfflineOnly(vendor.status)} />;
}
