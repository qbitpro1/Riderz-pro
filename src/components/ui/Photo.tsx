import { RemoteImage } from "./RemoteImage";
import { MEDIA, type MediaKey } from "@/lib/media";

type Props = {
  media: MediaKey;
  /** Responsive sizes hint — always pass one so mobile never fetches a desktop frame. */
  sizes: string;
  className?: string;
  priority?: boolean;
  /** Overrides the catalogue alt text when the surrounding copy needs specifics. Pass `""` for a decorative photo. */
  alt?: string;
  position?: string;
};

/**
 * Fill-mode automotive photo. The parent must be `relative` and sized.
 */
export function Photo({
  media,
  sizes,
  className = "",
  priority = false,
  alt,
  position = "center",
}: Props) {
  const asset = MEDIA[media];
  return (
    <RemoteImage
      quiet
      src={asset.src}
      alt={alt ?? asset.alt}
      fill
      sizes={sizes}
      quality={60}
      priority={priority}
      loading={priority ? undefined : "lazy"}
      className={`object-cover ${className}`}
      style={{ objectPosition: position }}
    />
  );
}
