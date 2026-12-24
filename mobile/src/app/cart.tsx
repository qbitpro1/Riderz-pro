import type { CartLine } from "@contract";
import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useConfig } from "@/api/queries";
import { usePricedCart } from "@/features/cart/usePricedCart";
import { CouponBox, useCoupon } from "@/features/checkout/CouponBox";
import { Sum } from "@/features/checkout/Sum";
import { rupees } from "@/lib/money";
import { useCart, type SavedLine } from "@/stores/cart";
import { useMe } from "@/stores/session";
import { radius, space, TOUCH_MIN, useColors } from "@/theme";
import { AddButton, Button, Card, EmptyState, Photo, Pressable, Text, useToast } from "@/ui";
import { ShoppingBag, Trash2 } from "@/ui/icons";

/** What is in the cart, at today's prices. */
export default function Cart() {
  const c = useColors();
  const router = useRouter();
  const me = useMe();
  const { bottom } = useSafeAreaInsets();
  const { lines, priced, last, items, error, retry, checking } = usePricedCart();
  const config = useConfig().data;
  const freeOver = config?.delivery.freeOver;

  const coupon = useCoupon(lines, priced?.ready === true);

  if (lines.length === 0) {
    return <EmptyState icon={ShoppingBag} title="Your cart is empty" body="Add something and it will wait for you here." action="Browse products" onAction={() => router.navigate("/categories")} />;
  }
  const t = priced?.totals;
  const delivery = coupon.answer?.delivery ?? t?.delivery ?? 0;
  const total = coupon.answer?.total ?? t?.total ?? 0;
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      {freeOver !== undefined && <FreeDelivery items={items} over={freeOver} />}
      <Card style={styles.lines}>
        {lines.map((l, i) => (
          <Line key={l.id} line={l} index={i} server={last?.lines.find((x) => x.id === l.id)} />
        ))}
      </Card>
      {error && !priced && (
        <View style={styles.free}>
          <Text variant="small" color="gold" accessibilityLiveRegion="polite">
            {error.message} The prices shown are the last ones we knew.
          </Text>
          <Button title="Try again" kind="outline" busy={checking} onPress={() => void retry()} />
        </View>
      )}
      <Card>
        <CouponBox lines={lines} coupon={coupon} />
      </Card>
      <Card>
        <Sum label="Products" value={rupees(items)} />
        {t && t.install > 0 && <Sum label="Installation" value={rupees(t.install)} />}
        {coupon.answer && coupon.answer.discount > 0 && <Sum label={`Coupon ${coupon.answer.code}`} value={`−${rupees(coupon.answer.discount)}`} good />}
        {t && <Sum label="Delivery" value={delivery === 0 ? "Free" : rupees(delivery)} good={delivery === 0} />}
        {t && <Sum label="Total" value={rupees(total)} strong />}
        {config?.gst && (
          <Text variant="small" color="dim">
            Prices include GST.
          </Text>
        )}
      </Card>
    </ScrollView>
      <View style={[styles.foot, { paddingBottom: bottom + space.md, borderTopColor: c.line }]}>
        <Button title={!priced ? (error && !checking ? "Prices not checked yet" : "Checking prices…") : priced.ready ? `Checkout · ${rupees(total)}` : "Remove what can't be ordered"} kind="accent" full disabled={!priced?.ready} onPress={() => router.push(me ? "/checkout" : { pathname: "/sign-in", params: { next: "/checkout" } })} />
      </View>
    </View>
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
      <Pressable onPress={() => router.push({ pathname: "/product/[slug]", params: { slug: l.slug, ...(l.seller ? { seller: l.seller.slug } : {}) } })} accessibilityLabel={`Open ${l.title}`} style={styles.photo}>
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
  bottom: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", rowGap: space.sm, marginTop: space.sm },
  remove: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: TOUCH_MIN, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1 },
  page: { flex: 1 },
  foot: { paddingHorizontal: space.lg, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth },
});
