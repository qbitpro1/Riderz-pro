import { useRouter } from "expo-router";
import { StyleSheet } from "react-native";
import { useShopper } from "@/stores/shopper";
import { radius, space, useColors } from "@/theme";
import { Pressable, Text } from "@/ui";
import { Car, ChevronDown } from "@/ui/icons";

/** The shopper's car, on top of the home screen. Tap to choose or change it. */
export function CarPill() {
  const c = useColors();
  const router = useRouter();
  const car = useShopper((s) => s.car);
  return (
    <Pressable
      onPress={() => router.push("/car")}
      hitSlop={6}
      accessibilityLabel={car ? `My car: ${car.label}. Change` : "Choose your car"}
      style={[styles.pill, { backgroundColor: car ? c.goodBg : c.surface, borderColor: car ? c.goodBg : c.line }]}
    >
      <Car size={17} color={car ? c.good : c.accent} />
      <Text variant="smallStrong" color={car ? "good" : "text"} numberOfLines={1} style={styles.name}>
        {car ? car.model : "What do you drive?"}
      </Text>
      <ChevronDown size={15} color={car ? c.good : c.dim} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { minHeight: 42, flexShrink: 1, flexDirection: "row", alignItems: "center", gap: space.xs + 2, paddingHorizontal: space.md, borderRadius: radius.round, borderWidth: 1 },
  name: { flexShrink: 1 },
});
