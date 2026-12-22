import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCategories } from "@/api/queries";
import { CartBar } from "@/features/cart/CartBar";
import { ProductGrid } from "@/features/shop/ProductGrid";
import { space, useColors } from "@/theme";

/** One list on its own: where banners and "See all" lead. */
export default function Shop() {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const { category, group, q } = useLocalSearchParams<{ category?: string; group?: string; q?: string }>();
  const base = useMemo(() => ({ category, group, q }), [category, group, q]);
  const k = useCategories().data?.find((x) => x.slug === category);
  const title = q ? `“${q}”` : (k?.groups.find((g) => g.slug === group)?.name ?? k?.name ?? "Products");
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <Stack.Screen options={{ title }} />
      <ProductGrid base={base} bottom={bottom} />
      <CartBar bottom={bottom} />
    </View>
  );
}

const styles = StyleSheet.create({ page: { flex: 1, paddingTop: space.sm } });
