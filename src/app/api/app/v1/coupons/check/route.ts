import { checkCoupon, couponRequestSchema } from "@/lib/server/app/cart";
import { appCustomer, appOk, appRoute } from "@/lib/server/app/http";
import { heldFor } from "@/lib/server/app/orders";
import { clientIp, rateLimit, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** POST { code, lines, mobile? } → { coupon }: what the code takes off this cart. Nothing is reserved. `Idempotency-Key` as for /cart. */
export const POST = appRoute(async (req) => {
  const me = await appCustomer(req);
  await rateLimit(`coupon-check:${me?.id ?? clientIp(req)}`, 30, 10 * 60);
  return appOk({ coupon: await checkCoupon(await readJson(req, couponRequestSchema, 32 * 1024), me?.id ?? null, await heldFor(req)) });
});
