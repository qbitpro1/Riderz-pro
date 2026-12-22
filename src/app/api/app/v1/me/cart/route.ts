import { cartRequestSchema, replaceCart, savedCart } from "@/lib/server/app/cart";
import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { rateLimit, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** GET → { cart }: the account's cart, the same one the website shows. */
export const GET = appRoute(async (req) => appOk({ cart: await savedCart((await requireAppCustomer(req)).id) }));

/** PUT { lines } → { cart }: replaces the account's cart. */
export const PUT = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  await rateLimit(`cust-cart:${me.id}`, 300, 10 * 60);
  const { lines } = await readJson(req, cartRequestSchema, 32 * 1024);
  return appOk({ cart: await replaceCart(me.id, lines) });
});
