import { requireAdmin } from "@/lib/server/admin-auth";
import { clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { resolveStray } from "@/lib/server/payments";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const schema = z.object({ note: z.string().trim().min(3, "Say how it was returned").max(300) });

/** POST { note }: this payment was returned to the customer from the Razorpay dashboard. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  guardMutation(req);
  const me = await requireAdmin("refunds");
  const { note } = await readJson(req, schema, 4 * 1024);
  await resolveStray(me.email, (await params).id, note, clientIp(req));
  return ok();
});
