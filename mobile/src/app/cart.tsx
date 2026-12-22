import type { CartLine } from "@contract";
import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useConfig } from "@/api/queries";
import { usePricedCart } from "@/features/cart/usePricedCart";
import { rupees } from "@/lib/money";
import { useCart, type SavedLine } from "@/stores/cart";
import { radius, space, useColors } from "@/theme";
import { AddButton, Card, EmptyState, Photo, Pressable, Text, useToast } from "@/ui";
import { ShoppingBag, Trash2 } from "@/ui/icons";

/** What is in the cart, at today's prices. Coupons, sign-in and placing the order come in phase 4. */
export default function Cart() {
  const c = useColors();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { lines, priced, last, items, error } = usePricedCart();
  const freeOver = useConfig().data?.delivery.freeOver;

  if (lines.length === 0) {
    return <EmptyState icon={ShoppingBag} title="Your cart is empty" body="Add something and it will wait for you here." action="Browse products" onAction={() => router.navigate("/categories")} />;
  }
  const t = priced?.totals;
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.body, { paddingBottom: bottom + space.xxl }]}>
      {freeOver !== undefined && <FreeDelivery items={items} over={freeOver} />}
      <Card style={styles.lines}>
        {lines.map((l, i) => (
          <Line key={l.id} line={l} index={i} server={last?.lines.find((x) => x.id === l.id)} />
        ))}
      </Card>
      {error && !priced && (
        <Text variant="small" color="gold">
          {error.message} The prices shown are the last ones we knew.
        </Text>
      )}
      <Card>
        <Sum label="Products" value={rupees(items)} />
        {t && t.install > 0 && <Sum label="Installation" value={rupees(t.install)} />}
        {t && <Sum label="Delivery" value={t.delivery === 0 ? "Free" : rupees(t.delivery)} good={t.delivery === 0} />}
        {t && <Sum label="Total" value={rupees(t.total)} strong />}
        <Text variant="small" color="dim">
          Prices include GST.
        </Text>
      </Card>
    </ScrollView>
  );
}

function FreeDelivery({ items, over }: { items: number; over: number }) {
  const c = useColors();
  const short = over - items;
  return (
    <View style={styles.free}>
      <Text variant="smallStrong" color={short > 0 ? "text" : "good"}>
        {short > 0 ? `Add ${rupees(short)} more for free delivery` : "You get free delivery"}
      </Text>
      <View style={[styles.track, { backgroundColor: c.raised }]}>
        <View style={[styles.fill, { width: `${Math.min(100, Math.max(2, (items / over) * 100))}%`, backgroundColor: c.good }]} />
      </View>
    </View>
  );
}

const PROBLEM: Partial<Record<CartLine["state"], string>> = { sold_out: "Sold out", coming_soon: "Coming soon: can't be ordered yet", gone: "No longer sold" };

function Line({ line: l, index, server: s }: { line: SavedLine; index: number; server?: CartLine }) {
  const c = useColors();
  const router = useRouter();
  const toast = useToast();
  const { setQty, remove, restore } = useCart();
  const problem = s ? (s.state === "short" ? `Only ${s.left} left` : PROBLEM[s.state]) : undefined;
  const price = s?.price ?? l.price;
  const changed = s?.price != null && s.price !== l.price ? `Price was ${rupees(l.price)}` : null;
  const takeOut = () => {
    remove(l.id);
    toast(`Removed ${l.title}`, { label: "Undo", onPress: () => restore(l, index) });
  };
  return (
    <View style={[styles.line, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
      <Pressable onPress={() => router.push({ pathname: "/product/[slug]", params: { slug: l.slug, ...(l.seller ? { seller: l.seller.slug } : {}) } })} accessibilityLabel={l.title} style={styles.photo}>
        {l.image && <Photo image={l.image} width={72} style={styles.grow} />}
      </Pressable>
      <View style={styles.words}>
        <Text variant="strong" numberOfLines={2}>
          {s && s.state !== "gone" ? s.title : l.title}
        </Text>
        {(l.variant || l.seller) && (
          <Text variant="small" color="muted" numberOfLines={1}>
            {[l.variant, l.seller?.name].filter(Boolean).join(" · ")}
          </Text>
        )}
        {problem ? (
          <Text variant="smallStrong" color="danger">
            {problem}
          </Text>
        ) : (
          changed && (
            <Text variant="small" color="gold">
              {changed}
            </Text>
          )
        )}
        <View style={styles.bottom}>
          <Text variant="heading" style={styles.grow}>
            {rupees(price * l.qty)}
          </Text>
          {s && s.price === null ? (
            <Pressable onPress={takeOut} accessibilityLabel={`Remove ${l.title}`} style={[styles.remove, { borderColor: c.line }]}>
              <Trash2 size={17} color={c.text} />
              <Text variant="smallStrong">Remove</Text>
            </Pressable>
          ) : (
            <AddButton name={l.title} qty={l.qty} onChange={(n) => (n === 0 ? takeOut() : setQty(l, n))} />
          )}
        </View>
      </View>
    </View>
  );
}

function Sum({ label, value, strong = false, good = false }: { label: string; value: string; strong?: boolean; good?: boolean }) {
  return (
    <View style={styles.sum}>
      <Text variant={strong ? "heading" : "body"} color={strong ? "text" : "muted"} style={styles.grow}>
        {label}
      </Text>
      <Text variant={strong ? "heading" : "strong"} color={good ? "good" : "text"}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: space.lg, gap: space.lg },
  free: { gap: space.sm },
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3 },
  lines: { paddingVertical: 0, gap: 0 },
  line: { flexDirection: "row", gap: space.md, paddingVertical: space.lg },
  photo: { width: 72, height: 72, borderRadius: radius.md, overflow: "hidden", backgroundColor: "#F3F4F5" },
  grow: { flex: 1 },
  words: { flex: 1, gap: 2 },
  bottom: { flexDirection: "row", alignItems: "center", marginTop: space.sm },
  remove: { flexDirection: "row", alignItems: "center", gap: space.sm, height: 40, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1 },
  sum: { flexDirection: "row", alignItems: "center" },
});
