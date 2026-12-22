import { verifyCodeSchema } from "@/lib/account/schemas";
import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { changeContact } from "@/lib/server/customers";
import { rateLimit, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** POST { identifier, code } → { customer } with the new mobile or email, verified. */
export const POST = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  await rateLimit(`cust-contact-verify:${me.id}`, 15, 10 * 60);
  const { identifier, code } = await readJson(req, verifyCodeSchema);
  await changeContact(me.id, identifier, code);
  return appOk({ customer: await requireAppCustomer(req) });
});
