import { AddProductForm } from "@/components/admin/products/AddProductForm";
import { listFamilies } from "@/lib/server/catalog";
import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import { ProductForm } from "@/components/vendor/dashboard/ProductForm";
import { isOfflineOnly } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";

export default async function NewProductPage({ searchParams }: { searchParams: Promise<{ shopCategory?: string }> }) {
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, "/vendor/dashboard/products/new");
  if (vendor.house) {
    return (
      <div className="max-w-4xl">
        <h1 className="display-3">ADD PRODUCT</h1>
        <p className="mt-2 max-w-2xl text-sm text-ash">It is in the shop as soon as you save. A SKU that already exists updates that product instead.</p>
        <AddProductForm families={await listFamilies()} apiBase="/api/vendor/house" />
      </div>
    );
  }
  // "Add product" from a shop category arrives with that category already picked (checked again on save).
  const { shopCategory } = await searchParams;
  return (
    <ProductForm
      product={null}
      commissionRate={vendor.commissionRate}
      readOnly={vendor.status === "suspended"}
      offlineOnly={isOfflineOnly(vendor.status)}
      initialShopCategory={typeof shopCategory === "string" && shopCategory.length <= 80 ? shopCategory : null}
    />
  );
}
