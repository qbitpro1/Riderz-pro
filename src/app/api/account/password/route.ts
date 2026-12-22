import { guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";
import { requireCustomer, setCustomerPassword } from "@/lib/server/customers";
import { setPasswordSchema } from "@/lib/account/schemas";

export const dynamic = "force-dynamic";

/** PUT { current?, next } → sets or changes the password; every other device is signed out. */
export const PUT = route(async (req: Request) => {
  guardMutation(req);
  const me = await requireCustomer();
  await rateLimit(`cust-pw-set:${me.id}`, 6, 15 * 60);
  const { current, next } = await readJson(req, setPasswordSchema);
  await setCustomerPassword(me.id, current, next, req.headers.get("user-agent"));
  return ok({ saved: true });
});
