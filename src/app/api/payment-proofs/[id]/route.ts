import { can } from "@/lib/admin/roles";
import { currentAdmin } from "@/lib/server/admin-auth";
import { currentCustomer } from "@/lib/server/customers";
import { fileResponse, loadFile } from "@/lib/server/files";
import { fail } from "@/lib/server/http";
import { CAN_SEE_DASHBOARD, currentVendor } from "@/lib/server/session";
import { proofOwners } from "@/lib/server/upi";

export const dynamic = "force-dynamic";

/**
 * A customer's UPI payment screenshot. For the team that handles orders, the customer who sent it and, once
 * the payment is approved, the sellers in that order. Everybody else gets the same answer as for no file.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const none = () => new Response("Not found", { status: 404 });
    const f = await loadFile((await params).id);
    if (!f || f.kind !== "payment_proof") return none();
    const of = await proofOwners(f.id);
    if (!of) return none();

    const admin = await currentAdmin();
    if (admin && can(admin.role, "orders.view")) return await fileResponse(req, f, "private");
    const customer = await currentCustomer();
    if (customer && customer.id === of.customerId) return await fileResponse(req, f, "private");
    if (of.approved) {
      const seller = await currentVendor();
      if (seller && CAN_SEE_DASHBOARD.includes(seller.status) && (seller.house ? of.house : of.vendors.includes(seller.id))) return await fileResponse(req, f, "private");
    }
    return none();
  } catch (err) {
    return fail(err);
  }
}
