import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { clientIp, readJson } from "@/lib/server/http";
import { reviewSchema, submitReview } from "@/lib/server/reviews";

export const dynamic = "force-dynamic";

/** POST a review of an order or a product in it → 201 { review: { id } }. Shown once an admin approves it. */
export const POST = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  return appOk({ review: await submitReview(me.id, await readJson(req, reviewSchema, 16 * 1024), clientIp(req)) }, 201);
});
