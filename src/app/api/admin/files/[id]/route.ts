import { fileResponse, loadFile } from "@/lib/server/files";
import { fail } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/admin-auth";

export const dynamic = "force-dynamic";

/** Any uploaded file, for the KYC and product review queues. Admin only (sellers role). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin("sellers");
    const f = await loadFile((await params).id);
    // A payment screenshot belongs to the orders team, not to those who check sellers (/api/payment-proofs/[id]).
    if (!f || f.kind === "payment_proof") return new Response("Not found", { status: 404 });
    return await fileResponse(req, f, "private");
  } catch (err) {
    return fail(err);
  }
}
