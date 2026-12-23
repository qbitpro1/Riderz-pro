import Link from "next/link";
import { HouseProducts } from "@/components/vendor/house/HouseProducts";
import { houseState } from "@/components/vendor/house/state";
import { houseProducts } from "@/lib/server/house-store";
import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import { listProducts } from "@/lib/server/vendor-catalogue";
import { ProductsList } from "@/components/vendor/dashboard/ProductsList";
import { PRODUCT_STATUSES, isOfflineOnly, type VendorProductStatus } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ status?: string; state?: string }> }) {
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, "/vendor/dashboard/products");
  if (vendor.house) {
    return (
      <div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="display-3">PRODUCTS</h1>
          <p className="flex gap-2">
            <Link href="/vendor/dashboard/products/new" className="btn btn-primary btn-sm">Add product</Link>
            <Link href="/vendor/dashboard/products/import" className="btn btn-outline btn-sm">Bulk import</Link>
          </p>
        </div>
        <p className="mt-2 max-w-2xl text-sm text-ash">Everything Riderzpro sells itself. Open a product to change its name, details, photos and the cars it fits.</p>
        <HouseProducts initial={await houseProducts()} initialState={houseState((await searchParams).state)} />
      </div>
    );
  }
  const { status } = await searchParams;
  const initialStatus = PRODUCT_STATUSES.includes(status as VendorProductStatus) ? (status as VendorProductStatus) : "all";
  const products = await listProducts(vendor.id, {});
  return <ProductsList initial={products} readOnly={vendor.status === "suspended"} offlineOnly={isOfflineOnly(vendor.status)} initialStatus={initialStatus} />;
}
