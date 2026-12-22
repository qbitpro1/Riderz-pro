import { knownCar, sellerProduct } from "@/lib/server/app/catalog";
import { appCached, appRoute } from "@/lib/server/app/http";

export const dynamic = "force-dynamic";

/** GET ?car= → { product }: an approved seller's product, in the same shape as Riderzpro's own. */
export const GET = appRoute<{ params: Promise<{ seller: string; slug: string }> }>(async (req, { params }) => {
  const { seller, slug } = await params;
  return appCached(req, { product: await sellerProduct(seller, slug, knownCar(new URL(req.url).searchParams.get("car"))) });
});
