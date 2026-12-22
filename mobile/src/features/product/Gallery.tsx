import type { AppImage } from "@contract";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Dots } from "@/features/home/Dots";
import { space } from "@/theme";
import { Photo } from "@/ui";

/** The product's photos, swiped sideways. A tap opens them full screen, where they can be zoomed. */
export function Gallery({ images, title, onOpen }: { images: AppImage[]; title: string; onOpen: (at: number) => void }) {
  const { width } = useWindowDimensions();
  const [at, setAt] = useState(0);
  const height = Math.min(width, 460);
  return (
    <View style={styles.wrap}>
      <FlatList
        horizontal
        pagingEnabled
        data={images}
        keyExtractor={(i, n) => `${n}-${i.url}`}
        showsHorizontalScrollIndicator={false}
        onScroll={(e) => setAt(Math.max(0, Math.min(images.length - 1, Math.round(e.nativeEvent.contentOffset.x / width))))}
        scrollEventThrottle={64}
        style={{ height, backgroundColor: images[0]?.tone === "dark" ? "#16191E" : "#F3F4F5" }}
        renderItem={({ item, index }) => (
          <Pressable onPress={() => onOpen(index)} accessibilityRole="imagebutton" accessibilityLabel={`Photo ${index + 1} of ${images.length}: ${title}`} accessibilityHint="Opens full screen">
            <Photo image={item} width={width} previewWidth={180} style={{ width, height }} />
          </Pressable>
        )}
      />
      {images.length > 1 && <Dots count={images.length} at={at} />}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: space.md } });
