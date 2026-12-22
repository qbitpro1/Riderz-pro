import { PackageOpen, Search, ShoppingBag } from "@/ui/icons";
import { useRef, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { ProductCard } from "@/features/catalog/ProductCard";
import { sampleProducts } from "@/lib/sample";
import { space, type as styles_, useColors, type Colors, type TypeName } from "@/theme";
import { AddButton, Button, Card, Chip, EmptyState, IconButton, Input, Price, Screen, Sheet, Skeleton, Text, useToast, type SheetRef } from "@/ui";

const noop = () => {};
const PRODUCTS = sampleProducts(6);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Every building block on one page, to check by eye in dark, light and large text. */
export default function DesignPage() {
  const c = useColors();
  const toast = useToast();
  const sheet = useRef<SheetRef>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState("All");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const card = (i: number) => {
    const p = PRODUCTS[i]!;
    return <ProductCard product={p} qty={qty[p.slug] ?? 0} width={180} onOpen={noop} onQty={(x, n) => setQty((q) => ({ ...q, [x.slug]: n }))} />;
  };

  return (
    <Screen header>
      <Section title="Product cards">
        <View style={styles.pair}>
          {card(0)}
          {card(1)}
        </View>
        <View style={styles.pair}>
          {card(5)}
          <ProductCard product={{ ...PRODUCTS[2]!, slug: "options", hasOptions: true }} qty={0} width={180} onOpen={noop} onQty={noop} />
        </View>
      </Section>

      <Section title="Buttons">
        <Button title="Place order" kind="accent" icon={ShoppingBag} full />
        <View style={styles.wrap}>
          <Button title="Continue" />
          <Button title="View cart" kind="outline" />
          <Button title="Skip" kind="ghost" />
          <Button title="Sold out" disabled />
          <Button
            title="Tap to wait"
            busy={busy}
            onPress={() => {
              setBusy(true);
              setTimeout(() => setBusy(false), 1500);
            }}
          />
          <IconButton icon={Search} label="Search" filled />
          <AddButton name="sample" qty={qty.sample ?? 0} onChange={(n) => setQty((q) => ({ ...q, sample: n }))} max={3} />
        </View>
      </Section>

      <Section title="Prices">
        <Price price={2499} mrp={4999} size="lg" />
        <Price price={2499} mrp={2499} />
      </Section>

      <Section title="Choices">
        <View style={styles.wrap}>
          {["All", "Covers", "Lighting", "Audio"].map((f) => (
            <Chip key={f} label={f} on={f === filter} onPress={() => setFilter(f)} />
          ))}
        </View>
      </Section>

      <Section title="Text boxes">
        <Input label="Full name" value={name} onChangeText={setName} placeholder="As on the delivery label" autoComplete="name" />
        <Input label="Pincode" defaultValue="1100" error="Enter a 6-digit pincode" keyboardType="number-pad" maxLength={6} />
      </Section>

      <Section title="Sheet and message">
        <View style={styles.wrap}>
          <Button title="Open sheet" kind="outline" onPress={() => sheet.current?.present()} />
          <Button title="Show message" kind="outline" onPress={() => toast("Removed from cart", { label: "Undo", onPress: () => toast("Put back") })} />
        </View>
      </Section>

      <Section title="Loading and empty">
        <View style={styles.pair}>
          {[0, 1].map((i) => (
            <View key={i} style={styles.loading}>
              <Skeleton height={150} round={10} />
              <Skeleton height={12} width="50%" />
              <Skeleton height={14} width="90%" />
              <Skeleton height={18} width="40%" />
            </View>
          ))}
        </View>
        <Card>
          <EmptyState icon={PackageOpen} title="No orders yet" body="Your orders and their tracking show up here." action="Start shopping" onAction={noop} />
        </Card>
      </Section>

      <Section title="Text">
        {(Object.keys(styles_) as TypeName[]).map((t) => (
          <Text key={t} variant={t}>
            {t}: Fits your Creta
          </Text>
        ))}
      </Section>

      <Section title="Colours">
        <View style={styles.wrap}>
          {(Object.keys(c) as (keyof Colors)[]).map((k) => (
            <View key={k} style={styles.swatch}>
              <View style={[styles.dot, { backgroundColor: c[k], borderColor: c.dim }]} />
              <Text variant="tiny" color="muted">
                {k}
              </Text>
            </View>
          ))}
        </View>
      </Section>

      <Sheet ref={sheet} title="Choose a colour">
        <Text color="muted">Sheets hold short choices, so the shopper never loses their place.</Text>
        <View style={styles.wrap}>
          <Chip label="Black" on />
          <Chip label="Silver" />
          <Chip label="Jungle camo" />
        </View>
        <Button title="Done" full onPress={() => sheet.current?.dismiss()} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  pair: { flexDirection: "row", gap: space.md },
  wrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.md },
  loading: { flex: 1, gap: space.sm },
  swatch: { alignItems: "center", gap: 4, width: 64 },
  dot: { width: 40, height: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
});
