import { listingSchema, photoIdsSchema, saveListing } from "@/lib/server/catalog-admin";
import { houseProducts, requireHouse } from "@/lib/server/house-store";
import { clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

/** GET → { products }: all of Riderzpro's own range. Only for the Riderzpro seller. */
export const GET = route(async () => {
  await requireHouse();
  return ok({ products: await houseProducts() });
});

const schema = z.object({ listing: listingSchema, photos: photoIdsSchema });

/** POST { listing, photos } → { slug, created }: adds a product, live at once; a known SKU is updated. */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  const me = await requireHouse();
  const { listing, photos } = await readJson(req, schema, 256 * 1024);
  return ok(await saveListing(listing, photos.length ? photos : null, me.email, clientIp(req)), 201);
});
