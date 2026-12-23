import { MAX_PHOTOS } from "@/lib/catalog/listing-import";
import { listingSchema, photoIdsSchema, saveListing, savePhotoFromUrl } from "@/lib/server/catalog-admin";
import { requireHouse } from "@/lib/server/house-store";
import { clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const schema = z.object({ listing: listingSchema, photos: photoIdsSchema, imageUrls: z.array(z.string().url().max(2000)).max(MAX_PHOTOS) });

/** POST { listing, photos, imageUrls } → { slug, created, photoErrors }: one row of a bulk import. */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  const me = await requireHouse();
  const { listing, photos, imageUrls } = await readJson(req, schema, 256 * 1024);
  const ids = [...photos];
  const photoErrors: string[] = [];
  for (const url of ids.length ? [] : imageUrls) {
    try {
      ids.push(await savePhotoFromUrl(url));
    } catch (e) {
      photoErrors.push(e instanceof Error ? e.message : `Couldn't download ${url}`);
    }
  }
  return ok({ ...(await saveListing(listing, ids.length ? ids : null, me.email, clientIp(req))), photoErrors });
});
