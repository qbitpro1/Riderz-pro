import { z } from "@/lib/zod";
import { clientIp, guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";
import { currentCustomer } from "@/lib/server/customers";
import { heldByKey, requestKey } from "@/lib/server/order-once";
import { checkCartLines } from "@/lib/server/orders";
import { deliveryRule } from "@/lib/server/site-settings";
import { releaseUnpaidOrdersSoon } from "@/lib/server/payments";
import { placeOrderSchema } from "@/components/cart/orderSchema";

export const dynamic = "force-dynamic";

const schema = z.object({ lines: placeOrderSchema.shape.lines.element.pick({ id: true, qty: true }).array().max(50) });

/**
 * POST { lines: [{ id, qty }] } → { lines: CartLineCheck[], delivery }: whether each cart line can be ordered
 * right now (coming soon, sold out, fewer left, no longer sold), so the cart can say so before
 * payment. Read only; the order checks everything again. Asked on every cart change, hence the
 * roomy limit.
 */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  await rateLimit(`cart-check:${clientIp(req)}`, 300, 10 * 60);
  const { lines } = await readJson(req, schema, 32 * 1024);
  // Unpaid orders past their time give their pieces back before anyone is told "sold out" for long.
  releaseUnpaidOrdersSoon();
  // The shopper's own unpaid order holds its pieces for them: those are not sold out to them.
  const held = req.headers.has("idempotency-key") ? await heldByKey((await currentCustomer())?.id ?? null, requestKey(req)) : null;
  const [checked, delivery] = await Promise.all([checkCartLines(lines, held?.qty), deliveryRule()]);
  return ok({ lines: checked, delivery });
});
