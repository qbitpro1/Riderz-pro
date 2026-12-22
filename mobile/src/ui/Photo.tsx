import type { AppImage } from "@contract";
import { Image, type ImageProps } from "expo-image";
import { useEffect, useState } from "react";
import { PixelRatio } from "react-native";
import { photo } from "@/api/client";
import { motion } from "@/theme";

const TRIES = 3;
const WAIT_MS = 1500;

type Props = Omit<ImageProps, "source" | "placeholder"> & {
  image: AppImage;
  /** How wide it is shown, in points: decides which size is downloaded. */
  width: number;
  /** A smaller size the phone probably has already, shown until the sharp one is here. */
  previewWidth?: number;
};

/** A photo from the shop. On a weak connection it quietly tries again instead of staying blank. */
export function Photo({ image, width, previewWidth, contentFit, transition = motion.normal, ...rest }: Props) {
  const uri = photo(image, width, PixelRatio.get());
  const [failed, setFailed] = useState<{ uri: string; times: number } | null>(null);
  // A recycled card shows another photo: its count starts again.
  const times = failed?.uri === uri ? failed.times : 0;
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (times === 0 || times >= TRIES) return;
    const t = setTimeout(() => setAttempt((n) => n + 1), WAIT_MS * times);
    return () => clearTimeout(t);
  }, [times]);
  return (
    <Image
      key={attempt}
      source={uri}
      placeholder={previewWidth ? photo(image, previewWidth, PixelRatio.get()) : undefined}
      placeholderContentFit={image.fit}
      contentFit={contentFit ?? image.fit}
      transition={transition}
      cachePolicy="memory-disk"
      accessible={false}
      {...rest}
      onError={() => setFailed({ uri, times: times + 1 })}
    />
  );
}
