import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useProduct } from "@/api/queries";
import { ZoomPhoto } from "@/features/product/ZoomPhoto";
import { useCarSlug } from "@/stores/shopper";
import { space } from "@/theme";
import { Pressable, Text } from "@/ui";
import { X } from "@/ui/icons";

/** The product's photos full screen, on black in both looks. */
export default function Photos() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const { slug, seller, at = "0" } = useLocalSearchParams<{ slug: string; seller?: string; at?: string }>();
  const images = useProduct(slug, seller ?? null, useCarSlug()).data?.images ?? [];
  const [index, setIndex] = useState(Number(at) || 0);
  const [zoomed, setZoomed] = useState(false);
  return (
    <View style={styles.page}>
      <View style={[styles.top, { top: top + space.sm }]} pointerEvents="box-none">
        <Pressable onPress={() => router.back()} accessibilityLabel="Close photos" style={styles.close}>
          <X size={22} color="#FFFFFF" />
        </Pressable>
        {images.length > 1 && (
          <Text variant="smallStrong" style={styles.count} accessibilityLabel={`Photo ${index + 1} of ${images.length}`} accessibilityLiveRegion="polite">
            {index + 1} / {images.length}
          </Text>
        )}
        <View style={styles.balance} />
      </View>
      <FlatList
        horizontal
        pagingEnabled
        // While a photo is zoomed, one finger moves the photo, not the list.
        scrollEnabled={!zoomed}
        data={images}
        keyExtractor={(i, n) => `${n}-${i.url}`}
        initialScrollIndex={Math.min(Number(at) || 0, Math.max(0, images.length - 1))}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index: i }) => <ZoomPhoto image={item} zoomed={zoomed && i === index} onZoom={setZoomed} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#000000" },
  top: { position: "absolute", zIndex: 1, left: space.md, right: space.md, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(30,33,38,0.7)" },
  balance: { width: 44 },
  count: { color: "#FFFFFF" },
});
