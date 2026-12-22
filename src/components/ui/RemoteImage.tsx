"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";
import { Icon } from "./Icon";

/**
 * A photo hosted somewhere else (a brand's own site, a seller's upload). When it can't be loaded the
 * space shows "Photo coming soon" instead of the browser's broken-image mark.
 */
export function RemoteImage(props: ImageProps) {
  const [failed, setFailed] = useState<ImageProps["src"] | null>(null);
  if (failed === props.src) {
    return (
      <span className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center" role="img" aria-label={props.alt}>
        <Icon name="bag" size={22} className="text-dim" />
        <span className="text-[11px] text-dim">Photo coming soon</span>
      </span>
    );
  }
  return <Image {...props} alt={props.alt} onError={() => setFailed(props.src)} />;
}
