import type { Address } from "@contract";
import { Redirect, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { refreshOrders, useAddresses } from "@/api/account";
import { useConfig } from "@/api/queries";
import { usePricedCart } from "@/features/cart/usePricedCart";
import { useCoupon } from "@/features/checkout/CouponBox";
import { checkLastPayment, checkWaitingUpi, placeOrder, type Outcome } from "@/features/checkout/place";
import { Sum } from "@/features/checkout/Sum";
import { Problem } from "@/features/shop/Problem";
import { haptic } from "@/lib/haptics";
import { rupees } from "@/lib/money";
import { count } from "@/lib/report";
import { countOf, useCart } from "@/stores/cart";
import { useCheckout, useCheckoutAddress, type OrderBody, type PayBy } from "@/stores/checkout";
import { useMe } from "@/stores/session";
import { radius, space, useColors } from "@/theme";
import { Button, Card, EmptyState, Input, Pressable, Sheet, Skeleton, Text, useAnnounce, type SheetRef } from "@/ui";
import { Banknote, Check, CreditCard, MapPin, Plus, QrCode, ShoppingBag, type LucideIcon } from "@/ui/icons";

/** One screen, one button: where it goes, how it is paid, what it costs. */
export default function Checkout() {
  const c = useColors();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const me = useMe();
  const { lines, priced, error: priceError, retry } = usePricedCart();
  const config = useConfig().data;
  const addresses = useAddresses();
  const chosen = useCheckoutAddress();
  const address = addresses.data?.find((a) => a.id === chosen.id) ?? addresses.data?.[0];
  const coupon = useCoupon(lines, priced?.ready === true);
  const waiting = useCheckout((s) => s.attempt?.number ?? null);
  const unpaid = useCheckout((s) => (s.attempt?.upi && s.attempt.customerId === me?.id ? s.attempt.upi : null));
  const [again, setAgain] = useState(false);

  const picker = useRef<SheetRef>(null);
  const [picked, setPicked] = useState<PayBy | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Exclude<Outcome, { state: "placed" }> | null>(null);

  useEffect(() => count("checkout"), []);
  // A payment that finished while the app was closed: straight to the order.
  useEffect(() => {
    if (!waiting) return;
    let here = true;
    checkLastPayment()
      .then((number) => {
        if (here && number) router.replace({ pathname: "/placed", params: { number, paid: "1" } });
      })
      .catch(() => {});
    return () => {
      here = false;
    };
  }, [waiting, router]);

  useEffect(() => void checkWaitingUpi(), []);

  if (!me) return <Redirect href={{ pathname: "/sign-in", params: { next: "/checkout" } }} />;
  if (lines.length === 0 && !busy) return <EmptyState icon={ShoppingBag} title="Your cart is empty" action="Browse products" onAction={() => router.navigate("/categories")} />;

  if (unpaid && !again && !busy) {
    return (
      <View style={[styles.page, styles.body, { backgroundColor: c.bg }]}>
        <Card>
          <Text variant="heading" accessibilityRole="header">Your order is waiting for payment</Text>
          <Text color="muted">
            Order {unpaid.number}, {rupees(unpaid.total)} by UPI. Already paid? Send the payment screenshot on the payment page; don&apos;t pay again.
          </Text>
          <Button title="Open the payment page" kind="accent" full onPress={() => router.push({ pathname: "/orders/[number]", params: { number: unpaid.number } })} />
          <Button title="Change my order instead" kind="ghost" full onPress={() => setAgain(true)} />
        </Card>
      </View>
    );
  }

  const totals = priced?.totals;
  const total = coupon.answer?.total ?? totals?.total ?? null;
  const online = config?.payments.online ?? false;
  const upi = config?.payments.upi ?? false;
  const cod = config?.payments.cod ?? false;
  // The server's limit is on what is collected at the door: after a coupon.
  const codOver = total !== null && config !== undefined && total > config.payments.codMax;
  const pay: PayBy | null = picked === "cod" && codOver ? null : (picked ?? (upi ? "upi" : online ? "online" : cod && !codOver ? "cod" : null));
  const missing = !address ? "Add an address" : !priced ? "Checking prices…" : !priced.ready ? "Fix the cart first" : coupon.checking ? "Checking coupon…" : coupon.problem ? "Remove the coupon first" : !pay ? (codOver && !online && !upi ? `Cash on delivery is up to ${rupees(config.payments.codMax)}` : "Choose how to pay") : null;

  const submit = async () => {
    if (!address || !pay || total === null || busy) return;
    setBusy(true);
    setOutcome(null);
    const body: OrderBody = {
      customer: { name: address.name, mobile: address.mobile, ...(me.email ? { email: me.email } : {}), address: address.address, city: address.city, state: address.state, pincode: address.pincode, ...(notes.trim() ? { notes: notes.trim() } : {}) },
      lines: lines.map((l) => ({ id: l.id, qty: l.qty, install: l.install })),
      paymentMethod: pay,
      ...(coupon.answer ? { couponCode: coupon.answer.code } : {}),
      expectedTotal: total,
    };
    try {
      const o = await placeOrder(body, me.id, { name: address.name, mobile: address.mobile, email: me.email ?? undefined });
      void refreshOrders();
      if (o.state === "placed") {
        count("order");
        haptic.success();
        if (o.upi) {
          // Paid on the order's own page, which can be opened again from Orders.
          if (router.canDismiss()) router.dismissAll();
          router.navigate("/orders");
          router.push({ pathname: "/orders/[number]", params: { number: o.number } });
          return;
        }
        router.replace({ pathname: "/placed", params: { number: o.number, total: String(o.total), ...(o.paid ? { paid: "1" } : {}) } });
        return;
      }
      haptic.error();
      setOutcome(o);
      if (o.state === "unpaid") count("payment_failed");
      // Something moved since: show the new prices next to the words.
      if (o.state === "refused") void retry();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        {unpaid && again && (
          <Text variant="small" color="gold">
            If you order again, order {unpaid.number} is cancelled. Already paid for it? Don&apos;t order again: open it in Orders and send your screenshot.
          </Text>
        )}
        <Text variant="heading" accessibilityRole="header">
          Deliver to
        </Text>
        {addresses.isPending ? (
          <Skeleton height={104} round={radius.lg} />
        ) : addresses.isError ? (
          <Problem error={addresses.error} onRetry={addresses.refetch} />
        ) : address ? (
          <Card>
            <View style={styles.row}>
              <MapPin size={20} color={c.accent} />
              <View style={styles.grow}>
                <AddressText a={address} />
              </View>
              <Pressable onPress={() => picker.current?.present()} hitSlop={14} accessibilityLabel="Change address">
                <Text variant="smallStrong" color="accent">
                  Change
                </Text>
              </Pressable>
            </View>
          </Card>
        ) : (
          <Button title="Add a delivery address" icon={Plus} kind="outline" full onPress={() => router.push("/address")} />
        )}

        <Text variant="heading" accessibilityRole="header">
          Pay with
        </Text>
        <Card style={styles.list} accessibilityRole="radiogroup">
          {upi && <Way icon={QrCode} title="UPI" body="Google Pay, PhonePe, Paytm or any UPI app" on={pay === "upi"} off={false} onPress={() => setPicked("upi")} />}
          {(online || !upi) && <Way icon={CreditCard} title="UPI, card or netbanking" body={online ? "Paid now, through Razorpay" : "Not available right now"} on={pay === "online"} off={!online} onPress={() => setPicked("online")} line={upi} />}
          <Way
            icon={Banknote}
            title="Cash on delivery"
            body={!cod ? "Not available right now" : codOver ? `For orders up to ${rupees(config.payments.codMax)}${upi ? ". Please pay this one by UPI." : ""}` : "Pay the courier when it arrives"}
            on={pay === "cod"}
            off={!cod || codOver}
            onPress={() => setPicked("cod")}
            line
          />
        </Card>

        <Input label="Note for delivery (optional)" value={notes} onChangeText={setNotes} maxLength={300} placeholder="Gate code, landmark…" />

        <Card>
          <Sum label={`Products (${countOf(lines)})`} value={totals ? rupees(totals.items) : "…"} />
          {totals && totals.install > 0 && <Sum label="Installation" value={rupees(totals.install)} />}
          {coupon.answer && coupon.answer.discount > 0 && <Sum label={`Coupon ${coupon.answer.code}`} value={`−${rupees(coupon.answer.discount)}`} good />}
          <Delivery fee={coupon.answer?.delivery ?? totals?.delivery} />
          <Sum label="Total" value={total === null ? "…" : rupees(total)} strong />
          {config && (
            <Text variant="small" color="dim">
              Dispatched within {config.delivery.dispatchHours} hours.{config.gst ? " Prices include GST." : ""}
            </Text>
          )}
        </Card>
        {priceError && !priced && <Problem error={priceError} onRetry={retry} />}
        {priced && !priced.ready && (
          <Notice text="Something in your cart can't be ordered any more." action="Open the cart" onPress={() => router.navigate("/cart")} />
        )}
        {coupon.problem && <Notice text={coupon.problem} action="Open the cart" onPress={() => router.navigate("/cart")} />}
        {outcome && <Result outcome={outcome} />}
        {outcome?.state === "refused" && outcome.code === "no_install_here" && (
          <Button
            title="Order without installation"
            kind="outline"
            full
            onPress={() => {
              useCart.getState().withoutInstall();
              setOutcome(null);
            }}
          />
        )}
      </ScrollView>

      <View style={[styles.foot, { paddingBottom: bottom + space.md, borderTopColor: c.line }]}>
        <Button title={missing ?? (outcome?.state === "unpaid" && outcome.sure && pay === "online" ? `Try again · ${rupees(total!)}` : pay === "cod" ? `Place order · ${rupees(total!)}` : pay === "upi" ? `Continue to pay ${rupees(total!)}` : `Pay ${rupees(total!)}`)} kind="accent" full busy={busy} disabled={missing !== null && address !== undefined} onPress={() => (address ? void submit() : router.push("/address"))} />
      </View>

      <Sheet ref={picker} title="Deliver to" long>
        {addresses.data?.map((a) => (
          <View key={a.id} style={[styles.option, { borderColor: a.id === address?.id ? c.good : c.line }]}>
            <Pressable
              accessibilityLabel={`${a.label}: ${a.address}, ${a.city}`}
              accessibilityState={{ selected: a.id === address?.id }}
              onPress={() => {
                chosen.pick(a.id);
                picker.current?.dismiss();
              }}
              style={styles.grow}
            >
              <AddressText a={a} />
            </Pressable>
            <Pressable
              hitSlop={12}
              accessibilityLabel={`Edit ${a.label}`}
              onPress={() => {
                picker.current?.dismiss();
                router.push({ pathname: "/address", params: { id: a.id } });
              }}
            >
              <Text variant="smallStrong" color="accent">
                Edit
              </Text>
            </Pressable>
          </View>
        ))}
        <Button
          title="Add another address"
          icon={Plus}
          kind="outline"
          full
          onPress={() => {
            picker.current?.dismiss();
            router.push("/address");
          }}
        />
      </Sheet>
    </View>
  );
}

const Delivery = ({ fee }: { fee: number | undefined }) => <Sum label="Delivery" value={fee === undefined ? "…" : fee === 0 ? "Free" : rupees(fee)} good={fee === 0} />;

function AddressText({ a }: { a: Address }) {
  return (
    <>
      <Text variant="strong">
        {a.label} · {a.name}
      </Text>
      <Text variant="small" color="muted">
        {a.address}, {a.city}, {a.state} {a.pincode}
      </Text>
      <Text variant="small" color="muted">
        {a.mobile}
      </Text>
    </>
  );
}

function Way({ icon: Icon, title, body, on, off, onPress, line = false }: { icon: LucideIcon; title: string; body: string; on: boolean; off: boolean; onPress: () => void; line?: boolean }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} disabled={off} faded={off} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: off }} accessibilityLabel={`${title}. ${body}`} style={[styles.way, line && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
      <Icon size={21} color={c.muted} />
      <View style={styles.grow}>
        <Text variant="strong">{title}</Text>
        <Text variant="small" color="muted">
          {body}
        </Text>
      </View>
      <View style={[styles.mark, { borderColor: on ? c.good : c.dim, backgroundColor: on ? c.goodBg : "transparent" }]}>{on && <Check size={14} color={c.good} strokeWidth={3} />}</View>
    </Pressable>
  );
}

function Notice({ text, action, onPress }: { text: string; action: string; onPress: () => void }) {
  return (
    <View style={styles.notice}>
      <Text color="gold">{text}</Text>
      <Button title={action} kind="outline" onPress={onPress} />
    </View>
  );
}

function Result({ outcome: o }: { outcome: Exclude<Outcome, { state: "placed" }> }) {
  const c = useColors();
  const title = o.state === "unpaid" ? `Order ${o.number} is waiting for payment` : o.state === "unknown" ? "No answer yet" : "Your order wasn't placed";
  useAnnounce(`${title}. ${o.message}`);
  return (
    <View style={[styles.result, { borderColor: o.state === "unpaid" && !o.sure ? c.gold : c.danger }]} accessibilityLiveRegion="assertive">
      <Text variant="strong">{title}</Text>
      <Text color="muted">{o.message}</Text>
      {o.state === "unpaid" && o.sure && (
        <Text variant="small" color="dim">
          We hold it for 30 minutes. If you choose another way to pay, or don&apos;t pay by then, it is cancelled by itself.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  body: { padding: space.lg, gap: space.md, paddingBottom: space.xl },
  row: { flexDirection: "row", gap: space.md },
  grow: { flex: 1 },
  list: { paddingVertical: 0, gap: 0 },
  way: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.lg },
  mark: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  foot: { paddingHorizontal: space.lg, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth },
  option: { flexDirection: "row", gap: space.md, borderWidth: 1, borderRadius: radius.lg, padding: space.lg },
  notice: { gap: space.sm },
  result: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, gap: space.xs },
});
