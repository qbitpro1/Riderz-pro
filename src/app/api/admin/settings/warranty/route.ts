import { normaliseCode } from "@/lib/coupons/types";
import { sqlOne } from "@/lib/db/client";
import { requireAdmin } from "@/lib/server/admin-auth";
import { ApiError, clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { setWarranty } from "@/lib/server/site-settings";
import { MONTHS_MAX } from "@/lib/warranty/types";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const months = `Enter whole months from 1 to ${MONTHS_MAX}, or leave it empty`;
const schema = z.object({
  coverMonths: z.number(months).int(months).min(1, months).max(MONTHS_MAX, months).nullable(),
  couponCode: z.string().max(40).nullable().transform((v) => (v ? normaliseCode(v) || null : null)),
});

/** PUT { coverMonths, couponCode } → the warranty on covers registered from now, and the thank-you coupon. Owner only; audit-logged. */
export const PUT = route(async (req: Request) => {
  guardMutation(req);
  const me = await requireAdmin("customers");
  if (me.role !== "owner") throw new ApiError(403, "not_allowed", "Only the owner can change this.");
  const value = await readJson(req, schema, 1024);
  if (value.couponCode && !(await sqlOne("SELECT 1 AS one FROM coupons WHERE code = $1 AND status = 'active'", [value.couponCode]))) {
    throw new ApiError(400, "invalid", "There is no active coupon with that code.", { couponCode: "Make it on Admin → Coupons first" });
  }
  await setWarranty(value, me, clientIp(req));
  return ok(value);
});
