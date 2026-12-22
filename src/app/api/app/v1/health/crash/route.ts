import { crashSchema, recordCrash } from "@/lib/server/app/health";
import { appInfo, appOk, appRoute } from "@/lib/server/app/http";
import { clientIp, rateLimit, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** POST { message, stack?, screen? } → a crash report. Says nothing about whose phone it was. */
export const POST = appRoute(async (req) => {
  await rateLimit(`app-crash:${clientIp(req)}`, 60, 60 * 60);
  await recordCrash(appInfo(req), await readJson(req, crashSchema, 16 * 1024));
  return appOk({}, 201);
});
