import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import { CatalogueImport } from "@/components/vendor/dashboard/CatalogueImport";
import { isOfflineOnly } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";

export default async function ImportProductsPage() {
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, "/vendor/dashboard/products/import");
  return <CatalogueImport readOnly={vendor.status === "suspended"} offlineOnly={isOfflineOnly(vendor.status)} storeName={vendor.storeName} />;
}
