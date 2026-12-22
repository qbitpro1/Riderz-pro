import { profileSchema } from "@/lib/account/schemas";
import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { deleteAccount, updateName } from "@/lib/server/customers";
import { readJson } from "@/lib/server/http";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

/** GET → { customer } */
export const GET = appRoute(async (req) => appOk({ customer: await requireAppCustomer(req) }));

/** PATCH { name } → { customer } */
export const PATCH = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  const { name } = await readJson(req, profileSchema);
  await updateName(me.id, name);
  return appOk({ customer: { ...me, name } });
});

const confirm = z.object({ confirm: z.literal("DELETE", { error: "Type DELETE to confirm" }) });

/** DELETE { confirm: "DELETE" } → the account is gone and every device signed out. Orders are kept, unlinked. */
export const DELETE = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  await readJson(req, confirm);
  await deleteAccount(me.id, "app");
  return appOk({ deleted: true });
});
