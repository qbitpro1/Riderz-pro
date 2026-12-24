import { saveCatalogPhoto } from "@/lib/server/files";
import { requireHouse } from "@/lib/server/house-store";
import { ApiError, guardMutation, ok, rateLimit, readForm, route } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** POST multipart { file } → { file: { id, url } }: a product photo, shrunk to WebP. */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  if (Number(req.headers.get("content-length") ?? 0) > 26 * 1024 * 1024) throw new ApiError(413, "file_too_large", "Photos must be under 25 MB.");
  const me = await requireHouse();
  const file = (await readForm(req)).get("file");
  if (!(file instanceof File)) throw new ApiError(400, "no_file", "Choose a photo to upload.");
  await rateLimit(`house-upload:${me.id}`, 3000, 60 * 60);
  const saved = await saveCatalogPhoto(file);
  return ok({ file: { ...saved, url: `/api/files/${saved.id}` } }, 201);
});
