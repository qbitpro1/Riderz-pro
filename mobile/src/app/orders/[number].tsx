import type { Order, OrderPart } from "@contract";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Linking, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useOrder, useTracking } from "@/api/account";
import { Sum } from "@/features/checkout/Sum";
import { reorder } from "@/features/orders/reorder";
import { ReviewSheet, type ReviewTarget } from "@/features/orders/ReviewSheet";
import { UpiPay } from "@/features/orders/UpiPay";
import { RiderMap } from "@/features/orders/RiderMap";
import { day, ORDER_STATUS, progress } from "@/features/orders/words";
import { Problem } from "@/features/shop/Problem";
import { rupees } from "@/lib/money";
import { useMe } from "@/stores/session";
import { radius, space, TOUCH_MIN, useBigText, useColors } from "@/theme";
import { Button, Card, EmptyState, Pressable, Skeleton, Text, useToast, type SheetRef } from "@/ui";
import { Bike, Check, FileText, MessageCircle, Package, RotateCcw, Star } from "@/ui/icons";

/** One order: where each parcel is, the rider on the map, what was paid, and what to do next. */
export default function OrderScreen() {
  const c = useColors();
  const router = useRouter();
  const toast = useToast();
  const { bottom } = useSafeAreaInsets();
  const { number } = useLocalSearchParams<{ number: string }>();
  const me = useMe();
  const { data: o, isError, error, refetch, isRefetching } = useOrder(number);
  const onRoad = o?.parts.some((p) => p.rider !== null && ["accepted", "picked_up"].includes(p.rider.status)) ?? false;
  const sheet = useRef<SheetRef>(null);
  const [target, setTarget] = useState<ReviewTarget | null>(null);
  const [adding, setAdding] = useState(false);

  if (!me) return <EmptyState icon={Package} title="Sign in to see this order" action="Sign in" onAction={() => router.push("/sign-in")} />;
  if (!o) return <View style={styles.body}>{isError ? <Problem error={error} onRetry={refetch} /> : <Skeleton height={260} round={radius.lg} />}</View>;

  const again = async () => {
    setAdding(true);
    const said = await reorder(o);
    setAdding(false);
    toast(said.text, said.added ? { label: "View cart", onPress: () => router.push("/cart") } : undefined);
  };
  const waiting = o.reviews.filter((r) => !r.reviewed);

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.body, { paddingBottom: bottom + space.xxl }]} refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={c.dim} />}>
      <View>
        <Text variant="title" accessibilityRole="header" selectable>
          {o.number}
        </Text>
        <Text color="muted">
          {day(o.createdAt)} · <Text color={ORDER_STATUS[o.status].color}>{ORDER_STATUS[o.status].text}</Text>
        </Text>
      </View>

      {o.payment && (
        <Text variant="strong" color={o.payment.status === "failed" ? "danger" : "text"}>
          {o.payment.label}
        </Text>
      )}
      {o.upiPayment && <UpiPay key={o.upiPayment.status} number={o.number} upi={o.upiPayment} onSent={() => void refetch()} />}
      {o.parts.map((p) => (
        <Parcel key={p.key} part={p} order={o} live={onRoad} />
      ))}

      {waiting.length > 0 && (
        <Card>
          <Text variant="heading" accessibilityRole="header">How was it?</Text>
          {waiting.map((r) => (
            <Pressable
              key={r.productSlug ?? "order"}
              onPress={() => {
                setTarget(r);
                sheet.current?.present();
              }}
              accessibilityLabel={`Review ${r.title}`}
              style={[styles.row, styles.tap]}
            >
              <Star size={19} color={c.gold} />
              <Text style={styles.grow} numberOfLines={2}>
                {r.title}
              </Text>
              <Text variant="smallStrong" color="accent">
                Review
              </Text>
            </Pressable>
          ))}
        </Card>
      )}

      <Card>
        <Sum label="Products" value={rupees(o.subtotal)} />
        {o.discount > 0 && <Sum label={o.couponCode ? `Coupon ${o.couponCode}` : "Discount"} value={`−${rupees(o.discount)}`} good />}
        <Sum label="Delivery" value={o.shipping === 0 ? "Free" : rupees(o.shipping)} good={o.shipping === 0} />
        <Sum label="Total" value={rupees(o.total)} strong />
        {o.payment !== null && o.payment.refundedRupees > 0 && <Sum label="Refunded" value={rupees(o.payment.refundedRupees)} good />}
      </Card>

      <Card style={styles.tight}>
        <Text variant="strong" accessibilityRole="header">Delivery address</Text>
        <Text color="muted">
          {o.name}, {o.address}, {o.city}, {o.state} {o.pincode}
        </Text>
        <Text color="muted">{o.phone}</Text>
        {o.notes && (
          <Text variant="small" color="dim">
            {o.notes}
          </Text>
        )}
      </Card>

      {o.parts.some((p) => p.deliveredAt !== null) || o.status === "completed" ? <Button title="View bill" icon={FileText} kind="outline" full onPress={() => router.push({ pathname: "/orders/invoice", params: { number: o.number } })} /> : o.status !== "cancelled" && <Text variant="small" color="dim">Your bill will be here once your order is delivered.</Text>}
      <Button title="Order again" icon={RotateCcw} kind="outline" full busy={adding} onPress={() => void again()} />
      <Button title="Get help with this order" icon={MessageCircle} kind="ghost" full onPress={() => router.push({ pathname: "/help/message", params: { order: o.number } })} />

      <ReviewSheet ref={sheet} order={o.number} target={target} onDone={() => { sheet.current?.dismiss(); void refetch(); }} />
    </ScrollView>
  );
}

function Parcel({ part: p, order: o, live }: { part: OrderPart; order: Order; live: boolean }) {
  const c = useColors();
  const router = useRouter();
  const g = progress(p, o);
  const tracking = useTracking(o.number, live);
  const job = tracking.data?.jobs.find((j) => j.key === p.key);
  // Four words side by side don't fit in very large text: a line each then.
  const big = useBigText();
  const code = p.rider?.status === "picked_up" ? p.rider.code : null;
  return (
    <Card>
      <Text variant="smallStrong" color="muted">
        From {p.seller}
      </Text>
      {g.ended ? (
        <Text variant="strong" color={g.ended === "Cancelled" ? "danger" : "gold"}>
          {g.ended}
        </Text>
      ) : (
        <View accessible accessibilityLabel={`${g.steps[g.done - 1]}, step ${g.done} of ${g.steps.length}`} style={big ? styles.list : styles.steps}>
          {g.steps.map((s, i) => big ? (
            <View key={s} style={styles.row}>
              <Dot on={i < g.done} />
              <Text color={i < g.done ? "text" : "dim"} style={styles.grow}>
                {s}
              </Text>
            </View>
          ) : (
            <View key={s} style={styles.step}>
              <View style={styles.bar}>
                <View style={[styles.line, { backgroundColor: i === 0 ? "transparent" : i < g.done ? c.good : c.raised }]} />
                <Dot on={i < g.done} />
                <View style={[styles.line, { backgroundColor: i === g.steps.length - 1 ? "transparent" : i < g.done - 1 ? c.good : c.raised }]} />
              </View>
              <Text variant="tiny" center color={i < g.done ? "text" : "dim"}>
                {s}
              </Text>
            </View>
          ))}
        </View>
      )}

      {job && job.status !== "delivered" && (
        <View style={styles.rider}>
          {job.rider && <RiderMap rider={job.rider} home={tracking.data?.deliveryPoint ?? null} route={job.route} />}
          <View style={styles.row}>
            <Bike size={20} color={c.accent} />
            <Text variant="strong" style={styles.grow}>
              {job.arrived ? `${job.riderFirstName} is at your door` : job.rider && job.etaMin !== null ? `${job.riderFirstName} arrives in about ${job.etaMin} min` : job.status === "picked_up" ? `${job.riderFirstName} has your parcel` : `${job.riderFirstName} is collecting your parcel`}
            </Text>
          </View>
        </View>
      )}
      {code && (
        <View style={[styles.code, { borderColor: c.gold }]} accessible accessibilityLabel={`Delivery code ${code.split("").join(" ")}`}>
          <Text variant="small" color="muted">
            Give the rider this code when you have the parcel
          </Text>
          <Text variant="display" color="gold">
            {code}
          </Text>
        </View>
      )}
      {p.courier && (
        <Text color="muted" selectable>
          {p.courier}
          {p.trackingNumber ? ` · ${p.trackingNumber}` : ""}
          {p.shippedAt ? ` · shipped ${day(p.shippedAt)}` : ""}
        </Text>
      )}
      {p.trackingUrl && <Button title="Track parcel" icon={Package} kind="outline" onPress={() => void Linking.openURL(p.trackingUrl!).catch(() => {})} />}

      {p.items.map((i) => (
        <Pressable
          key={i.id}
          disabled={!i.product}
          onPress={() => i.product && router.push({ pathname: "/product/[slug]", params: { slug: i.product.slug, ...(i.product.seller ? { seller: i.product.seller } : {}) } })}
          accessibilityLabel={`${i.title}, ${i.qty}, ${rupees(i.lineTotal)}`}
          style={[styles.item, { borderTopColor: c.line }]}
        >
          <View style={styles.grow}>
            <Text variant="strong">{i.title}</Text>
            <Text variant="small" color="muted">
              {[i.variant, `Quantity ${i.qty}`, i.installPrice > 0 ? `with installation ${rupees(i.installPrice)}${i.qty > 1 ? " each" : ""}` : null].filter(Boolean).join(" · ")}
            </Text>
          </View>
          <Text variant="strong">{rupees(i.lineTotal)}</Text>
        </Pressable>
      ))}
    </Card>
  );
}

function Dot({ on }: { on: boolean }) {
  const c = useColors();
  return <View style={[styles.dot, { backgroundColor: on ? c.good : c.raised }]}>{on && <Check size={11} color={c.goodBg} strokeWidth={4} />}</View>;
}

const DOT = 18;
const styles = StyleSheet.create({
  body: { padding: space.lg, gap: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 32 },
  tap: { minHeight: TOUCH_MIN },
  list: { gap: space.xs },
  grow: { flex: 1 },
  tight: { gap: space.xs },
  steps: { flexDirection: "row", marginHorizontal: -space.sm },
  step: { flex: 1, gap: space.xs },
  bar: { flexDirection: "row", alignItems: "center" },
  line: { flex: 1, height: 2 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, alignItems: "center", justifyContent: "center" },
  rider: { gap: space.sm },
  code: { borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, padding: space.md, alignItems: "center", gap: space.xs },
  item: { flexDirection: "row", gap: space.md, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.md },
});
