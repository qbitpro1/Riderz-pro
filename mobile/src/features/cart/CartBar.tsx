import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import Animated, { FadeOut, SlideInDown, useReducedMotion } from "react-native-reanimated";
import { useConfig } from "@/api/queries";
import { rupees } from "@/lib/money";
import { countOf } from "@/stores/cart";
import { motion, radius, space, useColors } from "@/theme";
import { Pressable, Text } from "@/ui";
import { ChevronRight, ShoppingBag } from "@/ui/icons";
import { usePricedCart } from "./usePricedCart";

/** Follows the shopper everywhere: how many, how much, and what is missing for free delivery. */
export function CartBar({ bottom = 0 }: { bottom?: number }) {
  const c = useColors();
  const router = useRouter();
  const still = useReducedMotion();
  const { lines, items } = usePricedCart();
  const freeOver = useConfig().data?.delivery.freeOver;
  if (lines.length === 0) return null;
  const count = countOf(lines);
  const short = freeOver === undefined ? null : freeOver - items;
  const hint = short === null ? "" : short > 0 ? `${rupees(short)} more for free delivery` : "Free delivery";
  return (
    <Animated.View entering={still ? undefined : SlideInDown.springify().damping(20).stiffness(220)} exiting={FadeOut.duration(motion.fast)} style={[styles.wrap, { paddingBottom: space.sm + bottom, backgroundColor: c.bg }]}>
      <Pressable
        onPress={() => router.push("/cart")}
        accessibilityLabel={`View cart: ${count} ${count === 1 ? "item" : "items"}, ${rupees(items)}. ${hint}`}
        style={[styles.bar, { backgroundColor: c.accent }]}
      >
        <ShoppingBag size={20} color={c.onAccent} />
        <View style={styles.words}>
          <Text variant="strong" style={{ color: c.onAccent }} numberOfLines={1}>
            {count} {count === 1 ? "item" : "items"} · {rupees(items)}
          </Text>
          {hint !== "" && (
            <Text variant="tiny" style={{ color: c.onAccent }} numberOfLines={1}>
              {hint}
            </Text>
          )}
        </View>
        <Text variant="button" style={{ color: c.onAccent }}>
          View cart
        </Text>
        <ChevronRight size={18} color={c.onAccent} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.md, paddingTop: space.sm },
  bar: { minHeight: 56, borderRadius: radius.lg, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", gap: space.md },
  words: { flex: 1 },
});
