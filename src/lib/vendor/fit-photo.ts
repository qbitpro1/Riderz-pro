/**
 * Makes a product photo ready to upload, in the browser: used by the product form and the bulk upload.
 */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 3 * 1024 * 1024;
/** Longest side of a photo after shrinking: plenty for the shop screen's full-size view. */
const MAX_SIDE = 2400;

/**
 * Phone camera photos are often over 3 MB, or HEIC: such a photo is redrawn as a JPEG of at most
 * MAX_SIDE pixels. Small JPG / PNG / WebP files go up untouched. Null when the browser can't read it.
 */
export async function fitPhoto(file: File): Promise<File | null> {
  if (PHOTO_TYPES.includes(file.type) && file.size <= MAX_BYTES) return file;
  if (file.type && !file.type.startsWith("image/")) return null;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff"; // transparent PNGs get a white background, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    for (const quality of [0.86, 0.75, 0.6]) {
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
      if (blob && blob.size <= MAX_BYTES) return new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "photo"}.jpg`, { type: "image/jpeg" });
    }
    return null;
  } catch {
    return null;
  }
}
