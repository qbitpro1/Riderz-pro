import { appCached, appRoute } from "@/lib/server/app/http";
import { offers } from "@/lib/server/app/home";

export const dynamic = "force-dynamic";

/** GET → { offers }: public coupons that are running. */
export const GET = appRoute(async (req) => appCached(req, { offers: await offers() }));
