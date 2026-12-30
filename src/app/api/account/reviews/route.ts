import { clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { currentCustomer, requireCustomer } from "@/lib/server/customers";
import { reviewAsk } from "@/lib/server/review-asks";
import { reviewSchema, submitReview } from "@/lib/server/reviews";

export const dynamic = "force-dynamic";

/** GET → { ask }: the newest delivered order the signed-in customer hasn't reviewed, or null (ReviewAsk). */
export const GET = route(async () => {
  const me = await currentCustomer();
  return ok({ ask: me ? await reviewAsk(me.id) : null });
});

/** POST { orderNumber, productSlug|null, rating, title?, body, name, city?, vehicle? } → 201. Shown once an admin approves it. */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  const me = await requireCustomer();
  const input = await readJson(req, reviewSchema, 16 * 1024);
  return ok({ review: await submitReview(me.id, input, clientIp(req)) }, 201);
});
