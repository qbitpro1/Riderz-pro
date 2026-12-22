import type { AppImage } from "@contract";
import type { CatalogImage } from "@/lib/catalog/types";
import { MEDIA, photoUrl, type MediaKey } from "@/lib/media";

/**
 * Photos for the app. The website's image resizer (/_next/image) serves them at the width the phone
 * needs, so an original of several megabytes never reaches a phone. `{w}` stands for that width.
 */

/** Widths the resizer accepts (next.config.ts deviceSizes / imageSizes) that suit phones. */
export const APP_IMAGE_WIDTHS = [128, 256, 420, 640, 828, 1200] as const;

const resized = (src: string) => `/_next/image?url=${encodeURIComponent(src)}&w={w}&q=75`;

/** Stock photos: the originals are 5 MB and more, so the resizer starts from a copy no wider than any phone needs. */
export const mediaImage = (key: MediaKey, alt?: string): AppImage => ({ url: resized(photoUrl(key, 1200, 80)), alt: alt ?? MEDIA[key].alt, fit: "cover", tone: "dark" });

export function appImage(image: CatalogImage | null | undefined, title: string): AppImage | null {
  if (!image || image.kind === "none") return null;
  if (image.kind === "media") return image.key in MEDIA ? mediaImage(image.key, image.alt ?? title) : null;
  return { url: resized(image.src), alt: image.alt || title, fit: image.fit, tone: image.tone };
}
