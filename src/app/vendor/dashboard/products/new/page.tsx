import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import { ProductForm } from "@/components/vendor/dashboard/ProductForm";
import { isOfflineOnly } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";

export default async function NewProductPage({ searchParams }: { searchParams: Promise<{ shopCategory?: string }> }) {
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, "/vendor/dashboard/products/new");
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
