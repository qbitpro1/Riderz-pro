import type { CouponAnswer } from "@contract";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api, ApiFailure } from "@/api/client";
import { haptic } from "@/lib/haptics";
import { rupees } from "@/lib/money";
import { toRequest, type SavedLine } from "@/stores/cart";
import { useHeldKey } from "./held";
import { useCheckout } from "@/stores/checkout";
import { space, TOUCH_MIN, useColors } from "@/theme";
import { Button, Input, Pressable, Text } from "@/ui";
import { TicketPercent } from "@/ui/icons";

const wants = (lines: SavedLine[]) => toRequest(lines).map((l) => ({ id: l.id, qty: l.qty, install: l.install ?? false }));
const ask = (code: string, lines: SavedLine[], held?: string, signal?: AbortSignal) => api<{ coupon: CouponAnswer }>("/coupons/check", { method: "POST", body: { code, lines: wants(lines) }, signal, once: held });

/** What the chosen coupon takes off this cart. Asked again whenever the cart changes. */
export function useCoupon(lines: SavedLine[], ready: boolean) {
  const code = useCheckout((s) => s.coupon);
  const held = useHeldKey();
  const q = useQuery({ queryKey: ["coupon", code, wants(lines), held ?? null], queryFn: ({ signal }) => ask(code!, lines, held, signal), enabled: ready && code !== null && lines.length > 0, select: (d) => d.coupon, staleTime: 30_000 });
  return { code, answer: code ? (q.data ?? null) : null, checking: code !== null && ready && q.isPending, problem: code && q.error ? (q.error instanceof ApiFailure ? q.error.message : "We couldn't check that code.") : null };
}

export function CouponBox({ lines, coupon }: { lines: SavedLine[]; coupon: ReturnType<typeof useCoupon> }) {
  const c = useColors();
  const setCoupon = useCheckout((s) => s.setCoupon);
  const held = useHeldKey();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = async () => {
    const code = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length < 3) return setError("Enter a coupon code");
    setBusy(true);
    setError(null);
    try {
      await ask(code, lines, held);
      haptic.success();
      setCoupon(code);
      setOpen(false);
      setText("");
    } catch (err) {
      haptic.error();
      setError(err instanceof ApiFailure ? (Object.values(err.fields)[0] ?? err.message) : "We couldn't check that code.");
    } finally {
      setBusy(false);
    }
  };

  if (coupon.code) {
    const a = coupon.answer;
    return (
      <View style={styles.row}>
        <TicketPercent size={20} color={coupon.problem ? c.danger : c.good} />
        <View style={styles.grow}>
          <Text variant="strong">{coupon.code}</Text>
          <Text variant="small" color={coupon.problem ? "danger" : "good"}>
            {coupon.problem ?? (a ? (a.discount > 0 ? `You save ${rupees(a.discount)}` : "Free delivery") : "Checking…")}
          </Text>
        </View>
        <Pressable onPress={() => setCoupon(null)} hitSlop={14} accessibilityLabel={`Remove coupon ${coupon.code}`}>
          <Text variant="smallStrong" color="accent">
            Remove
          </Text>
        </Pressable>
      </View>
    );
  }
  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} accessibilityLabel="Add a coupon" style={styles.row}>
        <TicketPercent size={20} color={c.gold} />
        <Text variant="strong" style={styles.grow}>
          Have a coupon?
        </Text>
        <Text variant="smallStrong" color="accent">
          Add
        </Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.form}>
      <Input label="Coupon code" value={text} onChangeText={setText} error={error} autoFocus autoCapitalize="characters" autoCorrect={false} returnKeyType="done" onSubmitEditing={() => void apply()} />
      <Button title="Apply" kind="outline" onPress={() => void apply()} busy={busy} full />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: TOUCH_MIN },
  grow: { flex: 1 },
  form: { gap: space.md },
});
