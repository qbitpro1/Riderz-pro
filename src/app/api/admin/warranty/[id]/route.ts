import { requireAdmin } from "@/lib/server/admin-auth";
import { clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { registrationAction } from "@/lib/server/warranty";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const schema = z.object({ action: z.enum(["stop_offers", "remove"]) });

/** POST { action }: stop offers to this person, or delete the registration because they asked. Audit-logged. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  guardMutation(req);
  const me = await requireAdmin("customers");
  const { action } = await readJson(req, schema, 1024);
  await registrationAction(me.email, (await params).id, action, clientIp(req));
  return ok();
});
