import { carSchema } from "@/lib/account/schemas";
import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { setCar } from "@/lib/server/customers";
import { readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** PUT { car | null } → { car }: the car chosen in "What do you drive?", shared with the website. */
export const PUT = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  const { car } = await readJson(req, carSchema);
  await setCar(me.id, car);
  return appOk({ car });
});
