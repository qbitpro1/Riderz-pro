import type { ProductDetail } from "@contract";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import type { MyCar } from "@/stores/shopper";
import { radius, space, TOUCH_MIN, useColors } from "@/theme";
import { Pressable, Text } from "@/ui";
import { Car, Check, X } from "@/ui/icons";

const SHOWN = 6;

/** Does it fit? Said as the catalogue states it: when the maker lists no cars, we don't guess. */
export function FitCheck({ fitment: f, car }: { fitment: ProductDetail["fitment"]; car: MyCar | null }) {
  const c = useColors();
  const router = useRouter();
  const [all, setAll] = useState(false);
  const yes = f.answer === "yes";
  const no = f.answer === "no";
  const Icon = yes ? Check : no ? X : Car;
  const title = !car
    ? "Will it fit your car?"
    : yes
      ? f.universal ? "Universal: works with any car" : `Fits your ${car.label}`
      : no ? `Not listed for your ${car.model}` : "We'll confirm the fit before sending it";
  const cars = all ? f.cars : f.cars.slice(0, SHOWN);
  return (
    <View style={[styles.box, { backgroundColor: yes ? c.goodBg : c.surface, borderColor: yes ? c.goodBg : c.line }]}>
      <View style={styles.row}>
        <Icon size={20} color={yes ? c.good : no ? c.danger : c.muted} strokeWidth={2.5} />
        <Text variant="strong" color={yes ? "good" : "text"} style={styles.grow}>
          {title}
        </Text>
        <Pressable onPress={() => router.push("/car")} hitSlop={14} accessibilityLabel={car ? "Change my car" : "Choose my car"}>
          <Text variant="smallStrong" color={yes ? "good" : "accent"}>
            {car ? "Change" : "Choose car"}
          </Text>
        </Pressable>
      </View>
      {!yes && f.cars.length > 0 && (
        <Text variant="small" color="muted">
          Made for {cars.join(", ")}
          {!all && f.cars.length > SHOWN && ` and ${f.cars.length - SHOWN} more`}
        </Text>
      )}
      {!yes && !all && f.cars.length > SHOWN && (
        <Pressable onPress={() => setAll(true)} style={styles.more}>
          <Text variant="smallStrong" color="accent">
            Show all {f.cars.length} cars
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  grow: { flex: 1 },
  more: { minHeight: TOUCH_MIN, justifyContent: "center", alignSelf: "flex-start" },
});
