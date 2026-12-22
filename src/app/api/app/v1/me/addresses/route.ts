import { addressSchema } from "@/lib/account/schemas";
import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { listAddresses, saveAddress } from "@/lib/server/customers";
import { readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** GET → { addresses }, the default one first */
export const GET = appRoute(async (req) => appOk({ addresses: await listAddresses((await requireAppCustomer(req)).id) }));

/** POST { address fields } → 201 { address } */
export const POST = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  return appOk({ address: await saveAddress(me.id, await readJson(req, addressSchema)) }, 201);
});
