import { linkPasswordSchema } from "@/lib/account/schemas";
import { clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { redeemPasswordLink } from "@/lib/server/password-links";

export const dynamic = "force-dynamic";

/** POST { token, password } → sets the password with a one-use link from our team, and signs in. */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  const { token, password } = await readJson(req, linkPasswordSchema, 4 * 1024);
  await redeemPasswordLink(token, password, req.headers.get("user-agent"), clientIp(req));
  return ok({ signedIn: true });
});
