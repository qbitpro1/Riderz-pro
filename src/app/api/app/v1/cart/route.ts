import { cartRequestSchema, viewCart } from "@/lib/server/app/cart";
import { appOk, appRoute } from "@/lib/server/app/http";
import { clientIp, rateLimit, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/**
 * POST { lines: [{ id, qty, install? }] } → { cart }: the whole cart as it stands now, with today's
 * prices, what can't be ordered and the totals. Nothing is saved or reserved.
 */
export const POST = appRoute(async (req) => {
  // Roomy: asked on every change, and many phones share one address on a mobile network.
  await rateLimit(`cart-check:${clientIp(req)}`, 1200, 10 * 60);
  const { lines } = await readJson(req, cartRequestSchema, 32 * 1024);
  return appOk({ cart: await viewCart(lines) });
});
