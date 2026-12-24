import { ApiError, guardMutation, ok, rateLimit, readForm, route } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/admin-auth";
import { saveAdminPhoto, saveCatalogPhoto } from "@/lib/server/files";

export const dynamic = "force-dynamic";

/**
 * POST multipart { kind: car_photo | build_photo | catalog_photo, file } → { file: { id, url } }. Catalogue role.
 * Car and build photos are public once their car or build is live; catalogue photos (Riderzpro's own
 * products, shrunk to WebP on upload) are public at once.
 */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > 26 * 1024 * 1024) throw new ApiError(413, "file_too_large", "Photos must be under 25 MB.");
  const me = await requireAdmin("catalog");
  const form = await readForm(req);
  const kind = String(form.get("kind") ?? "");
  const file = form.get("file");
  if (kind !== "car_photo" && kind !== "build_photo" && kind !== "catalog_photo") throw new ApiError(400, "bad_kind", "Unknown photo type.");
  if (!(file instanceof File)) throw new ApiError(400, "no_file", "Choose a photo to upload.");
  if (kind === "catalog_photo") {
    // A bulk import uploads a few hundred photos at once.
    await rateLimit(`admin-catalog-upload:${me.email}`, 3000, 60 * 60);
    const saved = await saveCatalogPhoto(file);
    return ok({ file: { ...saved, url: `/api/files/${saved.id}` } }, 201);
  }
  if (declared > 16 * 1024 * 1024) throw new ApiError(413, "file_too_large", "Photos must be under 15 MB.");
  await rateLimit(`admin-upload:${me.email}`, 300, 60 * 60);
  const saved = await saveAdminPhoto(kind, file);
  return ok({ file: { ...saved, url: `/api/admin/files/${saved.id}` } }, 201);
});
