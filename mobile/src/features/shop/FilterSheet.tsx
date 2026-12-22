import type { ProductList } from "@contract";
import type { Ref } from "react";
import { StyleSheet, View } from "react-native";
import type { Filters } from "@/api/queries";
import { rupees } from "@/lib/money";
import type { MyCar } from "@/stores/shopper";
import { space } from "@/theme";
import { Button, Chip, Sheet, Text, type SheetRef } from "@/ui";

const PRICES = [1000, 2500, 5000, 10_000];
const BRANDS_SHOWN = 14;

type Props = {
  ref: Ref<SheetRef>;
  filters: Filters;
  facets: ProductList["facets"];
  sorts: ProductList["sorts"];
  total: number;
  car: MyCar | null;
  onChange: (next: Filters) => void;
  onClear: () => void;
  onDone: () => void;
};

/** Sorting and filters. Each tap changes the list behind it at once, and the button says how many are left. */
export function FilterSheet({ ref, filters: f, facets, sorts, total, car, onChange, onClear, onDone }: Props) {
  const inStock = facets?.availability.find((a) => a.value === "in-stock")?.count ?? 0;
  const brands = facets?.brands ?? [];
  // A chosen brand stays visible even when it is far down the list.
  const shown = [...brands.slice(0, BRANDS_SHOWN), ...brands.slice(BRANDS_SHOWN).filter((b) => f.brand?.includes(b.value))];
  const toggleBrand = (value: string) => {
    const next = f.brand?.includes(value) ? f.brand.filter((b) => b !== value) : [...(f.brand ?? []), value];
    onChange({ ...f, brand: next.length ? next : undefined });
  };
  const buttons = (
    <View style={styles.buttons}>
      <Button title="Clear" kind="outline" onPress={onClear} />
      <View style={styles.grow}>
        <Button title={total === 1 ? "Show 1 product" : `Show ${total} products`} onPress={onDone} full />
      </View>
    </View>
  );
  return (
    <Sheet ref={ref} title="Sort and filter" long footer={buttons}>
      <Group title="Sort by">
        {sorts.map((s) => (
          <Chip key={s.key} label={s.label} on={(f.sort ?? "popular") === s.key} onPress={() => onChange({ ...f, sort: s.key === "popular" ? undefined : s.key })} />
        ))}
      </Group>
      <Group title="Show only">
        {car && <Chip label={`Fits my ${car.model}`} on={f.fits !== undefined} onPress={() => onChange({ ...f, fits: f.fits ? undefined : car.modelSlug })} />}
        <Chip label={inStock ? `In stock (${inStock})` : "In stock"} on={f.stock !== undefined} onPress={() => onChange({ ...f, stock: f.stock ? undefined : "in-stock" })} />
      </Group>
      <Group title="Price">
        {PRICES.map((n) => (
          <Chip key={n} label={`Under ${rupees(n)}`} on={f.max === n} onPress={() => onChange({ ...f, max: f.max === n ? undefined : n })} />
        ))}
      </Group>
      {shown.length > 1 && (
        <Group title="Brand">
          {shown.map((b) => (
            <Chip key={b.value} label={`${b.label} (${b.count})`} on={f.brand?.includes(b.value)} onPress={() => toggleBrand(b.value)} />
          ))}
        </Group>
      )}
    </Sheet>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Text variant="smallStrong" color="muted" accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  buttons: { flexDirection: "row", gap: space.md },
  grow: { flex: 1 },
});
