import { recordUsage, usageSchema } from "@/lib/server/app/health";
import { appInfo, appOk, appRoute } from "@/lib/server/app/http";
import { clientIp, rateLimit, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** POST { counts: { open: 1, add: 3 } } → added to the day's totals. */
export const POST = appRoute(async (req) => {
  await rateLimit(`app-usage:${clientIp(req)}`, 600, 60 * 60);
  await recordUsage(appInfo(req), await readJson(req, usageSchema, 2 * 1024));
  return appOk({}, 201);
});
