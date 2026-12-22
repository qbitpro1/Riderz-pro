import { houseProduct, knownCar } from "@/lib/server/app/catalog";
import { appCached, appRoute } from "@/lib/server/app/http";

export const dynamic = "force-dynamic";

/** GET ?car= → { product }: one of Riderzpro's own products. */
export const GET = appRoute<{ params: Promise<{ slug: string }> }>(async (req, { params }) =>
  appCached(req, { product: await houseProduct((await params).slug, knownCar(new URL(req.url).searchParams.get("car"))) }),
);
