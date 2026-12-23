import type { Category } from "@contract";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCategories } from "@/api/queries";
import { Problem } from "@/features/shop/Problem";
import { ProductGrid } from "@/features/shop/ProductGrid";
import { radius, space, useColors } from "@/theme";
import { Chip, Photo, Pressable, Skeleton, Text } from "@/ui";

const RAIL = 88;

/** Departments on the left, their products on the right. Each side scrolls on its own. */
export default function Categories() {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  const { open } = useLocalSearchParams<{ open?: string }>();
  const { data, error, isError, refetch } = useCategories();
  const [chosen, setChosen] = useState<{ slug: string; from?: string } | null>(null);
  // Home may ask for a department; a tap here since then wins.
  const slug = chosen && chosen.from === open ? chosen.slug : open;
  const current = data?.find((k) => k.slug === slug) ?? data?.[0];

  return (
    <View style={[styles.page, { paddingTop: top, backgroundColor: c.bg }]}>
      <Text variant="title" accessibilityRole="header" style={styles.title}>
        {current?.name ?? "Categories"}
      </Text>
      {isError && !data ? (
        <Problem error={error} onRetry={refetch} />
      ) : (
        <View style={[styles.sides, { borderTopColor: c.line }]}>
          <ScrollView accessibilityRole="tablist" style={[styles.rail, { borderRightColor: c.line }]} showsVerticalScrollIndicator={false} contentContainerStyle={styles.railBody}>
            {data
              ? data.map((k) => <RailItem key={k.slug} category={k} on={k.slug === current?.slug} onPress={() => setChosen({ slug: k.slug, from: open })} />)
              : Array.from({ length: 6 }, (_, i) => (
                  <View key={i} style={styles.item}>
                    <Skeleton width={52} height={52} round={26} />
                    <Skeleton width={56} height={10} />
                  </View>
                ))}
          </ScrollView>
          <View style={styles.fill}>{current && <Department key={current.slug} category={current} />}</View>
        </View>
      )}
    </View>
  );
}

function RailItem({ category: k, on, onPress }: { category: Category; on: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={k.name} style={[styles.item, on && { backgroundColor: c.surface }]}>
      {on && <View style={[styles.mark, { backgroundColor: c.accent }]} />}
      <View style={[styles.photo, { borderColor: on ? c.accent : c.line }]}>
        <Photo image={k.image} width={52} contentFit="cover" style={styles.fill} />
      </View>
      {/* The rail is as narrow as it can be: larger letters would break "Accessories" in two. */}
      <Text variant="tiny" center color={on ? "text" : "muted"} numberOfLines={3} maxFontSizeMultiplier={1.25}>
        {k.name}
      </Text>
    </Pressable>
  );
}

function Department({ category: k }: { category: Category }) {
  const [group, setGroup] = useState<string>();
  const base = useMemo(() => ({ category: k.slug, group }), [k.slug, group]);
  const groups =
    k.groups.length > 1 ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.groups}>
        <Chip label="All" on={!group} onPress={() => setGroup(undefined)} />
        {k.groups.map((g) => (
          <Chip key={g.slug} label={g.name} on={g.slug === group} onPress={() => setGroup(g.slug)} />
        ))}
      </ScrollView>
    ) : undefined;
  return <ProductGrid base={base} beside={RAIL} header={groups} />;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  title: { paddingHorizontal: space.lg, paddingVertical: space.md },
  sides: { flex: 1, flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth },
  rail: { width: RAIL, flexGrow: 0, borderRightWidth: StyleSheet.hairlineWidth },
  railBody: { paddingBottom: space.xl },
  item: { alignItems: "center", gap: space.xs + 2, paddingVertical: space.md, paddingHorizontal: space.xs },
  mark: { position: "absolute", left: 0, top: space.md, bottom: space.md, width: 3, borderRadius: 2 },
  photo: { width: 52, height: 52, borderRadius: radius.round, borderWidth: 1.5, overflow: "hidden" },
  fill: { flex: 1 },
  groups: { gap: space.sm, paddingHorizontal: space.md, paddingTop: space.md },
});
