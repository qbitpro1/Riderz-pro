import { BulkImport } from "@/components/admin/products/BulkImport";
import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import { CatalogueImport } from "@/components/vendor/dashboard/CatalogueImport";
import { isOfflineOnly } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";

export default async function ImportProductsPage() {
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, "/vendor/dashboard/products/import");
  if (vendor.house) {
    return (
      <div>
        <h1 className="display-3">BULK IMPORT</h1>
        <p className="mt-2 max-w-2xl text-sm text-ash">Upload your listing sheet and photos folder to add many products at once. A SKU that already exists is updated, so this also changes prices and stock in bulk.</p>
        <BulkImport apiBase="/api/vendor/house" />
      </div>
    );
  }
  return <CatalogueImport readOnly={vendor.status === "suspended"} offlineOnly={isOfflineOnly(vendor.status)} storeName={vendor.storeName} />;
}
