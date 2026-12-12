import { clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/admin-auth";
import { z } from "@/lib/zod";
import { listingSchema, photoIdsSchema, saveListing, savePhotoFromUrl } from "@/lib/server/catalog-admin";
import { MAX_PHOTOS } from "@/lib/catalog/listing-import";

export const dynamic = "force-dynamic";

const rowSchema = z.object({
  listing: listingSchema,
  /** Photos already uploaded from the chosen folder. */
  photos: photoIdsSchema,
  /** Photo links from the sheet, downloaded here when no folder photos were matched. */
  imageUrls: z.array(z.string().url().max(2000)).max(MAX_PHOTOS),
});

/**
 * POST { listing, photos, imageUrls } → { slug, created, photoErrors } saves one row of a bulk import
 * (the import page sends the rows one by one, so a big sheet shows progress and one bad row stops
 * nothing). Catalogue role.
 */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  const me = await requireAdmin("catalog");
  const { listing, photos, imageUrls } = await readJson(req, rowSchema, 256 * 1024);
  const ids = [...photos];
  const photoErrors: string[] = [];
  if (ids.length === 0) {
    for (const url of imageUrls) {
      try {
        ids.push(await savePhotoFromUrl(url));
      } catch (e) {
        photoErrors.push(e instanceof Error ? e.message : `Couldn't download ${url}`);
      }
    }
  }
  const saved = await saveListing(listing, ids.length ? ids : null, me.email, clientIp(req));
  return ok({ ...saved, photoErrors });
});
