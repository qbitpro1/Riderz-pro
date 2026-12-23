import { requireAdmin } from "@/lib/server/admin-auth";
import { houseLoginSchema, saveHouseLogin } from "@/lib/server/house-store";
import { ApiError, clientIp, guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** PUT { email, mobile, fullName, businessType, password } → { store }: makes the Riderzpro seller, or changes its login. Owner only. */
export const PUT = route(async (req: Request) => {
  guardMutation(req);
  const me = await requireAdmin("sellers");
  if (me.role !== "owner") throw new ApiError(403, "not_allowed", "Only the owner can set up the Riderzpro store.");
  await rateLimit(`house-login:${me.id}`, 10, 60 * 60);
  return ok({ store: await saveHouseLogin(await readJson(req, houseLoginSchema, 4 * 1024), me, clientIp(req)) });
});
