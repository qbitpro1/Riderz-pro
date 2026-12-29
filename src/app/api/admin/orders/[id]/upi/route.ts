import { z } from "@/lib/zod";
import { requireAdmin } from "@/lib/server/admin-auth";
import { clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { decideUpiProof } from "@/lib/server/upi";

export const dynamic = "force-dynamic";

const proofId = z.string().regex(/^upf_[A-Za-z0-9_-]{10,40}$/);
const schema = z.discriminatedUnion("approve", [
  z.object({ approve: z.literal(true), proofId }),
  z.object({ approve: z.literal(false), proofId, reason: z.string().trim().min(3, "Tell the customer what is wrong").max(300) }),
]);

/** [id] is an order id. The team approves or turns down one UPI payment screenshot. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  guardMutation(req);
  const me = await requireAdmin("orders");
  return ok(await decideUpiProof(me.email, (await params).id, await readJson(req, schema, 4 * 1024), clientIp(req)));
});
