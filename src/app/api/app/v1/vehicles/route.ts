import { vehicles } from "@/lib/server/app/catalog";
import { appCached, appRoute } from "@/lib/server/app/http";

export const dynamic = "force-dynamic";

/** GET → { vehicles } for "What do you drive?". Changes only with a website release. */
export const GET = appRoute(async (req) => appCached(req, { vehicles: vehicles() }, 24 * 60 * 60));
