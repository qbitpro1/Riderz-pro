import { allItems, categoriesOf } from "@/lib/server/app/catalog";
import { appCached, appRoute } from "@/lib/server/app/http";

export const dynamic = "force-dynamic";

/** GET → { categories }: departments and groups that have products, with counts. */
export const GET = appRoute(async (req) => appCached(req, { categories: categoriesOf((await allItems()).items) }));
