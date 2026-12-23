import type { AppLink, HomeSection } from "@contract";
import { useState } from "react";
import { FlatList, StyleSheet, useWindowDimensions, View } from "react-native";
import { MAX_TEXT, motion, radius, space, type } from "@/theme";
import { Photo, Pressable, Shade, Text } from "@/ui";
import { ArrowRight } from "@/ui/icons";
import { Dots } from "./Dots";

type Banner = Extract<HomeSection, { type: "banners" }>["banners"][number];
const GAP = space.md;
const WHITE = "#FFFFFF";
/** Two title lines, two small ones and the button's; and the space around and between them. */
const LINES = type.title.lineHeight * 2 + type.small.lineHeight * 3;
const ROUND = space.lg * 2 + space.xs * 3;

/** Big slides, moved by the finger only: a slide that changes by itself is gone before it is read. */
export function Banners({ banners, onOpen }: { banners: Banner[]; onOpen: (l: AppLink) => void }) {
  const { width: screen, fontScale } = useWindowDimensions();
  // Every slide the same height, with room for five lines at the phone's text size.
  const height = Math.max(208, Math.ceil(LINES * Math.min(fontScale, MAX_TEXT)) + ROUND);
  const [at, setAt] = useState(0);
  // The next slide peeks in, which says "swipe" without words.
  const width = Math.min(screen - space.lg * 2 - (banners.length > 1 ? space.lg : 0), 520);
  const step = width + GAP;
  return (
    <View style={styles.wrap}>
      <FlatList
        horizontal
        data={banners}
        keyExtractor={(b) => b.title}
        snapToInterval={step}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pad}
        onScroll={(e) => setAt(Math.max(0, Math.min(banners.length - 1, Math.round(e.nativeEvent.contentOffset.x / step))))}
        scrollEventThrottle={64}
        renderItem={({ item: b }) => (
          <Pressable onPress={() => onOpen(b.link)} accessibilityLabel={`${b.title}. ${b.text}`} accessibilityHint={b.button} style={[styles.slide, { width, height }]}>
            <Photo image={b.image} width={width} contentFit="cover" transition={motion.slow} style={StyleSheet.absoluteFill} />
            <Shade />
            <View style={styles.words}>
              <Text variant="title" style={styles.white} numberOfLines={2}>
                {b.title}
              </Text>
              <Text variant="small" style={styles.soft} numberOfLines={2}>
                {b.text}
              </Text>
              <View style={styles.button}>
                <Text variant="smallStrong" style={styles.white} numberOfLines={1}>
                  {b.button}
                </Text>
                <ArrowRight size={16} color={WHITE} />
              </View>
            </View>
          </Pressable>
        )}
      />
      {banners.length > 1 && <Dots count={banners.length} at={at} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  pad: { paddingHorizontal: space.lg, gap: GAP },
  slide: { borderRadius: radius.lg, overflow: "hidden", backgroundColor: "#16191E", justifyContent: "flex-end" },
  words: { padding: space.lg, gap: space.xs },
  white: { color: WHITE },
  soft: { color: "#D5D9DE" },
  button: { flexDirection: "row", alignItems: "center", gap: space.xs, marginTop: space.xs },
});
