import { verifyCodeSchema } from "@/lib/account/schemas";
import { appAgent, appOk, appRoute } from "@/lib/server/app/http";
import { signedIn } from "@/lib/server/app/sign-in";
import { signInWithCode } from "@/lib/server/customers";
import { clientIp, rateLimit, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** POST { identifier, code } → { token, customer, created }. The first code opens the account. */
export const POST = appRoute(async (req) => {
  await rateLimit(`cust-verify-ip:${clientIp(req)}`, 20, 10 * 60);
  const { identifier, code } = await readJson(req, verifyCodeSchema);
  const { token, created } = await signInWithCode(identifier, code, appAgent(req), "app");
  return appOk(await signedIn(token, created));
});
