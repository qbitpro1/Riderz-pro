import { appCached, appRoute } from "@/lib/server/app/http";
import { appConfig } from "@/lib/server/app/home";

export const dynamic = "force-dynamic";

/** GET → { config }: payment methods, delivery fee, limits, the oldest allowed app version, the notice. */
export const GET = appRoute(async (req) => appCached(req, { config: await appConfig() }));
