import { addressSchema } from "@/lib/account/schemas";
import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { deleteAddress, saveAddress } from "@/lib/server/customers";
import { ApiError, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const addressId = async ({ params }: Ctx) => {
  const { id } = await params;
  if (!/^adr_[A-Za-z0-9_-]{10,40}$/.test(id)) throw new ApiError(404, "not_found", "That address was not found.");
  return id;
};

/** PUT { address fields } → { address } */
export const PUT = appRoute<Ctx>(async (req, ctx) => {
  const me = await requireAppCustomer(req);
  const id = await addressId(ctx);
  return appOk({ address: await saveAddress(me.id, await readJson(req, addressSchema), id) });
});

/** DELETE → { deleted: true } */
export const DELETE = appRoute<Ctx>(async (req, ctx) => {
  const me = await requireAppCustomer(req);
  await deleteAddress(me.id, await addressId(ctx));
  return appOk({ deleted: true });
});
