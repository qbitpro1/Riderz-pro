import { requireAdmin } from "@/lib/server/admin-auth";
import { ApiError, clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { createPasswordLink } from "@/lib/server/password-links";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const schema = z.object({ checked: z.literal(true, { error: "Check who is asking first" }) });

/** POST { checked: true } → a one-use link for a customer who forgot their password. Answered once, never stored. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  guardMutation(req);
  const me = await requireAdmin("customers.password");
  await readJson(req, schema, 1024);
  const { id } = await params;
  if (!/^cus_[A-Za-z0-9_-]{6,40}$/.test(id)) throw new ApiError(404, "not_found", "This customer no longer exists.");
  return ok(await createPasswordLink(me, id, clientIp(req)), 201);
});
