import { ok, route } from "@/lib/server/http";
import { CAN_SEE_DASHBOARD, requireVendor } from "@/lib/server/session";
import { vendorOverview } from "@/lib/server/vendor-catalogue";

export const dynamic = "force-dynamic";

/** GET → { overview: { kpis, recentOrders, attention } } for the signed-in vendor. */
export const GET = route(async () => {
  const vendor = await requireVendor(CAN_SEE_DASHBOARD);
  return ok({ overview: await vendorOverview(vendor.id, vendor.commissionRate, vendor.storeOnly) });
});
