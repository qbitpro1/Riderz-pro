import { HouseProducts } from "@/components/vendor/house/HouseProducts";
import { houseState } from "@/components/vendor/house/state";
import { houseProducts } from "@/lib/server/house-store";
import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import { listProducts } from "@/lib/server/vendor-catalogue";
import { InventoryTable } from "@/components/vendor/dashboard/InventoryTable";
import { isOfflineOnly } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, "/vendor/dashboard/inventory");
  if (vendor.house) {
    return (
      <div>
        <h1 className="display-3">INVENTORY</h1>
        <p className="mt-2 max-w-2xl text-sm text-ash">How many you have. Leave a count empty for what you make to order or don’t count.</p>
        <HouseProducts initial={await houseProducts()} initialState={houseState((await searchParams).state)} />
      </div>
    );
  }
  const products = (await listProducts(vendor.id, {})).filter((p) => p.status !== "archived");
  return <InventoryTable initial={products} readOnly={vendor.status === "suspended"} offlineOnly={isOfflineOnly(vendor.status)} />;
}
