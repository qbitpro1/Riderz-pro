import type { ProductCard } from "@contract";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useProducts, type Filters } from "@/api/queries";
import { useCarSlug, useShopper } from "@/stores/shopper";
import { radius, space, TOUCH_MIN, useColors } from "@/theme";
import { Chip, EmptyState, Pressable, Text, type SheetRef } from "@/ui";
import { PackageOpen, SlidersHorizontal } from "@/ui/icons";
import { useCardActions } from "./actions";
import { FilterSheet } from "./FilterSheet";
import { Problem } from "./Problem";
import { CardSkeleton } from "./ProductRow";
import { ShopCard } from "./ShopCard";

const COLUMNS = 2;
const GAP = space.md;

type Props = {
  /** What this list is about: a search, a category, a group. The shopper's own filters are added to it. */
  base: Filters;
  /** Space taken beside the grid, by the category rail. */
  beside?: number;
  header?: ReactElement;
  /** Shown instead of the usual words when nothing is found and no filter is on. */
  empty?: ReactElement;
  bottom?: number;
};

const countOf = (f: Filters) => Object.values(f).filter((v) => v !== undefined).length;

/** Products in two columns: loads the next page before the end is reached, with sorting and filters on top. */
export function ProductGrid({ base, beside = 0, header, empty, bottom = 0 }: Props) {
  const c = useColors();
  const { width: screen } = useWindowDimensions();
  const car = useShopper((s) => s.car);
  const carSlug = useCarSlug();
  const actions = useCardActions();
  const sheet = useRef<SheetRef>(null);
  const [mine, setMine] = useState<Filters>({});

  const filters = useMemo<Filters>(() => ({ ...base, ...mine, ...(carSlug ? { car: carSlug } : {}) }), [base, mine, carSlug]);
  const list = useProducts(filters);
  // Another search, sort or filter starts at the top, not in the middle of the new results.
  const grid = useRef<FlashListRef<ProductCard>>(null);
  useEffect(() => grid.current?.scrollToOffset({ offset: 0, animated: false }), [filters]);
  const first = list.data?.pages[0];
  const products = useMemo(() => list.data?.pages.flatMap((p) => p.products) ?? [], [list.data]);
  const pad = beside ? GAP : space.lg;
  const width = (screen - beside - pad * 2 - GAP * (COLUMNS - 1)) / COLUMNS;
  const on = countOf(mine);
  // "swift car cover" was checked for a Swift, whatever the shopper drives.
  const checked = first?.car;
  const fitsText = checked && checked.slug !== carSlug ? `Fits ${checked.name}` : undefined;

  const toolbar = (
    <View style={styles.top}>
      {header}
      {/* A row that scrolls sideways, so nothing wraps on a small phone. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.tools, { paddingHorizontal: pad }]}>
        <Pressable
          onPress={() => sheet.current?.present()}
          accessibilityLabel={on ? `Sort and filter, ${on} on` : "Sort and filter"}
          style={[styles.filter, { borderColor: on ? c.text : c.line, backgroundColor: c.surface }]}
        >
          <SlidersHorizontal size={16} color={c.text} />
          <Text variant="smallStrong">{on ? `Filters · ${on}` : "Filters"}</Text>
        </Pressable>
        {car && <Chip label={`Fits my ${car.model}`} on={mine.fits !== undefined} onPress={() => setMine({ ...mine, fits: mine.fits ? undefined : car.modelSlug })} />}
        <Chip label="In stock" on={mine.stock !== undefined} onPress={() => setMine({ ...mine, stock: mine.stock ? undefined : "in-stock" })} />
      </ScrollView>
      {first && (
        <Text variant="small" color="dim" style={{ paddingHorizontal: pad }} accessibilityLiveRegion="polite">
          {first.total === 1 ? "1 product" : `${first.total} products`}
        </Text>
      )}
    </View>
  );

  return (
    <View style={styles.fill}>
      <FlashList
        ref={grid}
        data={products}
        numColumns={COLUMNS}
        keyExtractor={(p) => p.lineId}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: pad - GAP / 2, paddingBottom: bottom + space.xl }}
        ListHeaderComponent={toolbar}
        // The header sits inside the list's own padding; pull it back out to the edges.
        ListHeaderComponentStyle={{ marginHorizontal: GAP / 2 - pad }}
        onEndReachedThreshold={1.2}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) list.fetchNextPage();
        }}
        refreshing={list.isRefetching && !list.isFetchingNextPage && !list.isPlaceholderData}
        onRefresh={list.refetch}
        style={list.isPlaceholderData && styles.waiting}
        renderItem={({ item }) => (
          <View style={styles.cell}>
            <ShopCard product={item} width={width} fitsText={fitsText} {...actions} />
          </View>
        )}
        ListEmptyComponent={
          list.isError ? (
            <Problem error={list.error} onRetry={list.refetch} />
          ) : list.isPending ? (
            <View style={styles.loading}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={{ width, marginHorizontal: GAP / 2 }}>
                  <CardSkeleton />
                </View>
              ))}
            </View>
          ) : on ? (
            <EmptyState icon={PackageOpen} title="Nothing matches those filters" action="Clear filters" onAction={() => setMine({})} />
          ) : (
            (empty ?? <EmptyState icon={PackageOpen} title="Nothing here yet" body="We're adding products all the time." />)
          )
        }
        ListFooterComponent={
          list.isFetchingNextPage ? (
            <ActivityIndicator color={c.dim} style={styles.more} />
          ) : list.isFetchNextPageError ? (
            <Problem error={list.error} onRetry={list.fetchNextPage} />
          ) : null
        }
      />
      <FilterSheet
        ref={sheet}
        filters={mine}
        facets={first?.facets ?? null}
        sorts={first?.sorts ?? []}
        total={first?.total ?? 0}
        car={car}
        onChange={setMine}
        onClear={() => setMine({})}
        onDone={() => sheet.current?.dismiss()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { gap: space.md, paddingBottom: space.md },
  tools: { gap: space.sm, alignItems: "center" },
  filter: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: TOUCH_MIN, paddingHorizontal: space.lg, borderRadius: radius.round, borderWidth: 1 },
  cell: { flex: 1, paddingHorizontal: GAP / 2 },
  loading: { flexDirection: "row", flexWrap: "wrap" },
  waiting: { opacity: 0.55 },
  more: { paddingVertical: space.xl },
});
