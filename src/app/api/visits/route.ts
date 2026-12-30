import { cookies } from "next/headers";
import { ADMIN_COOKIE } from "@/lib/server/admin-auth";
import { clientIp, guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";
import { recordVisit, visitSchema } from "@/lib/server/site-visits";

export const dynamic = "force-dynamic";

/** POST { path, referrer?, first?, ms? }: a shopper opened a page (VisitCounter). The team's own visits are not counted. */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  const visit = await readJson(req, visitSchema, 4 * 1024);
  if ((await cookies()).has(ADMIN_COOKIE)) return ok();
  const ip = clientIp(req);
  await rateLimit(`visits:${ip}`, 300, 10 * 60);
  await recordVisit(visit, { ip, userAgent: req.headers.get("user-agent") ?? "", host: req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "" });
  return ok();
});
