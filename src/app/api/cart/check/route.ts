import { z } from "@/lib/zod";
import { clientIp, guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";
import { checkCartLines } from "@/lib/server/orders";
import { placeOrderSchema } from "@/components/cart/orderSchema";

export const dynamic = "force-dynamic";

const schema = z.object({ lines: placeOrderSchema.shape.lines.element.pick({ id: true, qty: true }).array().max(50) });

/**
 * POST { lines: [{ id, qty }] } → { lines: CartLineCheck[] }: whether each cart line can be ordered
 * right now (coming soon, sold out, fewer left, no longer sold), so the cart can say so before
 * payment. Read only; the order checks everything again. Asked on every cart change, hence the
 * roomy limit.
 */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  await rateLimit(`cart-check:${clientIp(req)}`, 300, 10 * 60);
  const { lines } = await readJson(req, schema, 32 * 1024);
  return ok({ lines: await checkCartLines(lines) });
});
