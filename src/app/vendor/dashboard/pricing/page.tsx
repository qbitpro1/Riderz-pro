import { gstRegistered } from "@/lib/invoice/supplier";
import { HouseProducts } from "@/components/vendor/house/HouseProducts";
import { houseState } from "@/components/vendor/house/state";
import { houseProducts } from "@/lib/server/house-store";
import { CAN_SEE_DASHBOARD, vendorPage } from "@/lib/server/session";
import { listProducts } from "@/lib/server/vendor-catalogue";
import { PricingTable } from "@/components/vendor/dashboard/PricingTable";
import { isOfflineOnly } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const vendor = await vendorPage(CAN_SEE_DASHBOARD, "/vendor/dashboard/pricing");
  if (vendor.house) {
    return (
      <div>
        <h1 className="display-3">PRICING</h1>
        <p className="mt-2 max-w-2xl text-sm text-ash">{gstRegistered() && "Prices include GST. "}A product without a price can’t be ordered.</p>
        <HouseProducts initial={await houseProducts()} initialState={houseState((await searchParams).state)} />
      </div>
    );
  }
  const products = (await listProducts(vendor.id, {})).filter((p) => p.status !== "archived");
  return <PricingTable initial={products} readOnly={vendor.status === "suspended"} offlineOnly={isOfflineOnly(vendor.status)} commissionRate={vendor.commissionRate} />;
}
