import { useState, type Ref } from "react";
import { StyleSheet, View } from "react-native";
import { api, ApiFailure } from "@/api/client";
import { haptic } from "@/lib/haptics";
import { useMe } from "@/stores/session";
import { useShopper } from "@/stores/shopper";
import { space, useColors } from "@/theme";
import { Button, Input, Pressable, Sheet, Text, useToast, type SheetRef } from "@/ui";
import { Star } from "@/ui/icons";

export type ReviewTarget = { productSlug: string | null; title: string };

export function ReviewSheet({ ref, order, target, onDone }: { ref: Ref<SheetRef>; order: string; target: ReviewTarget | null; onDone: () => void }) {
  return (
    <Sheet ref={ref} title={target?.title ?? "Review"} long>
      {target && <Form key={target.productSlug ?? "order"} order={order} target={target} onDone={onDone} />}
    </Sheet>
  );
}

function Form({ order, target, onDone }: { order: string; target: ReviewTarget; onDone: () => void }) {
  const c = useColors();
  const toast = useToast();
  const me = useMe();
  const car = useShopper((s) => s.car);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [name, setName] = useState(me?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const wrong = rating === 0 ? "Tap the stars first" : body.trim().length < 10 ? "Tell us a little more (10 characters or more)" : name.trim().length < 2 ? "Enter your name" : null;
    if (wrong) return setError(wrong);
    setBusy(true);
    try {
      await api("/me/reviews", { method: "POST", body: { orderNumber: order, productSlug: target.productSlug, rating, body: body.trim(), name: name.trim(), ...(car ? { vehicle: car.label.slice(0, 60) } : {}) } });
      haptic.success();
      toast("Thank you. Your review shows once we've read it.");
      onDone();
    } catch (err) {
      haptic.error();
      setError(err instanceof ApiFailure ? (Object.values(err.fields)[0] ?? err.message) : "Couldn't send it. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.form}>
      <View style={styles.stars} accessibilityRole="radiogroup">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: rating === n }} accessibilityLabel={n === 1 ? "1 star" : `${n} stars`} onPress={() => { haptic.tap(); setRating(n); setError(null); }} style={styles.star}>
            <Star size={34} color={c.gold} fill={n <= rating ? c.gold : "none"} />
          </Pressable>
        ))}
      </View>
      <Input label="Your review" value={body} onChangeText={setBody} multiline maxLength={1500} placeholder="Fit, quality, delivery…" error={error} />
      <Input label="Name shown with it" value={name} onChangeText={setName} maxLength={60} />
      <Text variant="small" color="dim">
        Shown with your name{car ? ` and ${car.label}` : ""}.
      </Text>
      <Button title="Send review" onPress={() => void send()} busy={busy} full />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: space.lg }, stars: { flexDirection: "row", justifyContent: "center" }, star: { padding: space.sm } });
