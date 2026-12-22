import { passwordSignInSchema } from "@/lib/account/schemas";
import { appAgent, appOk, appRoute } from "@/lib/server/app/http";
import { signedIn } from "@/lib/server/app/sign-in";
import { signInWithPassword } from "@/lib/server/customers";
import { clientIp, rateLimit, readJson } from "@/lib/server/http";
import { sha256 } from "@/lib/server/security";

export const dynamic = "force-dynamic";

/** POST { identifier, password } → { token, customer, created: false }. */
export const POST = appRoute(async (req) => {
  await rateLimit(`cust-pw-ip:${clientIp(req)}`, 30, 15 * 60);
  const { identifier, password } = await readJson(req, passwordSignInSchema);
  await rateLimit(`cust-pw-id:${sha256(identifier.target)}`, 8, 15 * 60);
  return appOk(await signedIn(await signInWithPassword(identifier, password, appAgent(req), "app"), false));
});
