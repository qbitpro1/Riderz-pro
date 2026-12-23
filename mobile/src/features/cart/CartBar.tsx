import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useEffect, useRef } from "react";
import Animated, { FadeOut, SlideInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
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
  const count = countOf(lines);
  // A small nod when something lands in the cart, so the eye finds it.
  const nod = useSharedValue(1);
  const before = useRef(count);
  useEffect(() => {
    if (count > before.current && before.current > 0 && !still) nod.set(withSequence(withTiming(1.18, { duration: motion.fast }), withSpring(1, { damping: 9, stiffness: 260 })));
    before.current = count;
  }, [count, nod, still]);
  const bag = useAnimatedStyle(() => ({ transform: [{ scale: nod.get() }] }));
  if (lines.length === 0) return null;
  const short = freeOver === undefined ? null : freeOver - items;
  const hint = short === null ? "" : short > 0 ? `${rupees(short)} more for free delivery` : "Free delivery";
  return (
    <Animated.View entering={still ? undefined : SlideInDown.springify().damping(20).stiffness(220)} exiting={FadeOut.duration(motion.fast)} style={[styles.wrap, { paddingBottom: space.sm + bottom, backgroundColor: c.bg }]}>
      <Pressable
        onPress={() => router.push("/cart")}
        accessibilityLabel={`View cart: ${count} ${count === 1 ? "item" : "items"}, ${rupees(items)}. ${hint}`}
        style={[styles.bar, { backgroundColor: c.accent }]}
      >
        <Animated.View style={bag}>
          <ShoppingBag size={20} color={c.onAccent} />
        </Animated.View>
        <View style={styles.words}>
          <Text variant="strong" style={{ color: c.onAccent }} numberOfLines={2}>
            {count} {count === 1 ? "item" : "items"} · {rupees(items)}
          </Text>
          {hint !== "" && (
            <Text variant="tiny" style={{ color: c.onAccent }} numberOfLines={2}>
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
  bar: { minHeight: 56, paddingVertical: space.sm, borderRadius: radius.lg, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", gap: space.md },
  words: { flex: 1 },
});
