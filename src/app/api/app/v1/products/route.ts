import { listProducts } from "@/lib/server/app/catalog";
import { appCached, appRoute } from "@/lib/server/app/http";

export const dynamic = "force-dynamic";

/**
 * GET ?category&group&brand&min&max&stock&fits&q&sort&car&cursor → a page of 24.
 * The filters are the website's shop filters; see listProducts.
 */
export const GET = appRoute(async (req) => appCached(req, await listProducts(new URL(req.url).searchParams)));
