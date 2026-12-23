import type { ProductCard as Product } from "@contract";
import { FlashList } from "@shopify/flash-list";
import { StyleSheet, View } from "react-native";
import { space, TOUCH_MIN } from "@/theme";
import { Pressable, Skeleton, Text } from "@/ui";
import { useCardActions } from "./actions";
import { ShopCard } from "./ShopCard";

const WIDTH = 158;

const Gap = () => <View style={styles.gap} />;

/** Products side by side, with a title above. */
export function ProductRow({ title, products, onMore }: { title: string; products: Product[]; onMore?: () => void }) {
  const actions = useCardActions();
  return (
    <View style={styles.row}>
      <RowTitle title={title} onMore={onMore} />
      <FlashList
        horizontal
        data={products}
        keyExtractor={(p) => p.lineId}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pad}
        ItemSeparatorComponent={Gap}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <ShopCard product={item} width={WIDTH} {...actions} />
          </View>
        )}
      />
    </View>
  );
}

export function RowTitle({ title, onMore }: { title: string; onMore?: () => void }) {
  return (
    <View style={styles.title}>
      <Text variant="heading" accessibilityRole="header" style={styles.grow}>
        {title}
      </Text>
      {onMore && (
        <Pressable onPress={onMore} hitSlop={14} accessibilityLabel={`See all: ${title}`}>
          <Text variant="smallStrong" color="accent">
            See all
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export function CardSkeleton() {
  return (
    <View style={styles.skeleton}>
      <View style={styles.square}>
        <Skeleton height={400} round={10} />
      </View>
      <Skeleton width="45%" height={12} />
      <Skeleton width="90%" height={14} />
      <Skeleton width="60%" height={18} />
      <Skeleton height={TOUCH_MIN} round={10} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.md },
  pad: { paddingHorizontal: space.lg },
  gap: { width: space.md },
  card: { width: WIDTH },
  title: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.lg },
  grow: { flex: 1 },
  skeleton: { flex: 1, gap: space.sm, paddingBottom: space.lg },
  square: { aspectRatio: 1, overflow: "hidden", borderRadius: 10 },
});
