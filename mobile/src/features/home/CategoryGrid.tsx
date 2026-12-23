import type { Category } from "@contract";
import { StyleSheet, View } from "react-native";
import { RowTitle } from "@/features/shop/ProductRow";
import { radius, space, useBigText, useColors } from "@/theme";
import { Photo, Pressable, Text } from "@/ui";

/** Every department as a small tile, four in a row; three when the phone's text is very large. */
export function CategoryGrid({ title, categories, onOpen }: { title: string; categories: Category[]; onOpen: (c: Category) => void }) {
  const c = useColors();
  const big = useBigText();
  return (
    <View style={styles.wrap}>
      <RowTitle title={title} />
      <View style={styles.grid}>
        {categories.map((k) => (
          <Pressable key={k.slug} onPress={() => onOpen(k)} accessibilityLabel={`${k.name}, ${k.count} products`} style={[styles.tile, big && styles.wide]}>
            <View style={[styles.photo, { backgroundColor: c.surface, borderColor: c.line }]}>
              <Photo image={k.image} width={90} contentFit="cover" style={styles.fill} />
            </View>
            <Text variant="tiny" center numberOfLines={2}>
              {k.name}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: space.md, rowGap: space.lg },
  tile: { width: "25%", paddingHorizontal: space.xs, gap: space.xs + 2 },
  wide: { width: "33.333%" },
  photo: { aspectRatio: 1, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  fill: { flex: 1 },
});
