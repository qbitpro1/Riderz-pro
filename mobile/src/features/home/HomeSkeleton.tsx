import { StyleSheet, View } from "react-native";
import { CardSkeleton } from "@/features/shop/ProductRow";
import { space } from "@/theme";
import { Skeleton } from "@/ui";

/** The home screen's shape, for the very first visit. Later visits open with the last one. */
export function HomeSkeleton() {
  return (
    <View style={styles.wrap}>
      <Skeleton height={208} round={16} />
      <View style={styles.tiles}>
        {Array.from({ length: 8 }, (_, i) => (
          <View key={i} style={styles.tile}>
            <Skeleton height={76} round={16} />
            <Skeleton height={11} />
          </View>
        ))}
      </View>
      <View style={styles.cards}>
        <CardSkeleton />
        <CardSkeleton />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.lg, gap: space.xl },
  tiles: { flexDirection: "row", flexWrap: "wrap", rowGap: space.lg, marginHorizontal: -space.xs },
  tile: { width: "25%", paddingHorizontal: space.xs, gap: space.sm },
  cards: { flexDirection: "row", gap: space.md },
});
