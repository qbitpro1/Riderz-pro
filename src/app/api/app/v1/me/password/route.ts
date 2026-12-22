import { setPasswordSchema } from "@/lib/account/schemas";
import { appAgent, appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { signedIn } from "@/lib/server/app/sign-in";
import { setCustomerPassword } from "@/lib/server/customers";
import { rateLimit, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** PUT { current?, next } → { token, customer }. Every session ends; this phone goes on with the new token. */
export const PUT = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  await rateLimit(`cust-pw-set:${me.id}`, 6, 15 * 60);
  const { current, next } = await readJson(req, setPasswordSchema);
  return appOk(await signedIn(await setCustomerPassword(me.id, current, next, appAgent(req), "app"), false));
});
