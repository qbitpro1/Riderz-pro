import { z } from "@/lib/zod";
import { ApiError, clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/admin-auth";
import { setSellerCoversOnly } from "@/lib/server/site-settings";

export const dynamic = "force-dynamic";

const schema = z.object({ coversOnly: z.boolean() });

/**
 * PUT { coversOnly } → the owner's "Covers only" switch for sellers' products on the website
 * (src/lib/server/site-settings.ts). On: sellers' products that aren't covers show "Coming soon".
 * Off: every approved, in-stock seller product can be bought. Owner only; audit-logged.
 */
export const PUT = route(async (req: Request) => {
  guardMutation(req);
  const me = await requireAdmin("sellers");
  if (me.role !== "owner") throw new ApiError(403, "not_allowed", "Only the owner can change what sellers may sell.");
  const { coversOnly } = await readJson(req, schema, 1024);
  await setSellerCoversOnly(coversOnly, me, clientIp(req));
  return ok({ coversOnly });
});
