import { knownCar } from "@/lib/server/app/catalog";
import { appCached, appRoute } from "@/lib/server/app/http";
import { homeSections } from "@/lib/server/app/home";

export const dynamic = "force-dynamic";

/** GET ?car=<model slug> → { sections } as arranged on Admin → App home. */
export const GET = appRoute(async (req) => appCached(req, { sections: await homeSections(knownCar(new URL(req.url).searchParams.get("car"))) }));
