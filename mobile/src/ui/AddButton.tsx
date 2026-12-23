import { Minus, Plus } from "./icons";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { haptic } from "@/lib/haptics";
import { motion, radius, TOUCH, TOUCH_MIN, useColors } from "@/theme";
import { Pressable } from "./Pressable";
import { Text } from "./Text";

type Props = {
  /** What is being added, for screen readers. */
  name: string;
  qty: number;
  onChange: (qty: number) => void;
  /** The most that can be ordered (stock, or the cart's limit of 99). */
  max?: number;
  /** As wide as what it sits in, for product cards. */
  full?: boolean;
  /** The main action of its page: filled, and said in full. */
  strong?: boolean;
};

/** "Add" turns into − 1 + in the same place. It changes at once; the server catches up later. */
export function AddButton({ name, qty, onChange, max = 99, full = false, strong = false }: Props) {
  const c = useColors();
  // Only a tap fades the new state in. A card scrolling into view must not start an animation.
  const [tapped, setTapped] = useState(false);
  const appear = tapped ? FadeIn.duration(motion.fast) : undefined;
  const change = (to: number) => {
    setTapped(true);
    haptic.tap();
    onChange(to);
  };
  const atMax = qty >= max;
  return (
    <View style={[styles.box, full && styles.full, strong && styles.strong]}>
      {qty === 0 ? (
        <Animated.View key="add" entering={appear} style={styles.fill}>
          <Pressable onPress={() => change(1)} accessibilityLabel={`Add ${name} to cart`} style={[styles.fill, styles.middle, styles.outline, { borderColor: c.accent, backgroundColor: strong ? c.accent : c.bg }]}>
            {/* The box can't grow, so in a narrow one very large words shrink to fit. */}
            <Text variant="button" color={strong ? "onAccent" : "accent"} numberOfLines={1} adjustsFontSizeToFit>
              {strong ? "Add to cart" : "Add"}
            </Text>
          </Pressable>
        </Animated.View>
      ) : (
        <Animated.View key="count" entering={appear} style={[styles.fill, styles.row, { backgroundColor: c.accent }]}>
          <Pressable onPress={() => change(qty - 1)} hitSlop={6} accessibilityLabel={qty === 1 ? `Remove ${name} from cart` : `One less ${name}`} style={styles.side}>
            <Minus size={18} color={c.onAccent} strokeWidth={2.5} />
          </Pressable>
          <Text variant="button" style={{ color: c.onAccent }} accessibilityLabel={`${qty} in cart`} accessibilityLiveRegion="polite">
            {qty}
          </Text>
          <Pressable onPress={() => change(qty + 1)} disabled={atMax} faded={atMax} hitSlop={6} accessibilityLabel={`One more ${name}`} accessibilityState={{ disabled: atMax }} style={styles.side}>
            <Plus size={18} color={c.onAccent} strokeWidth={2.5} />
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Fixed size: swapping Add for the counter never moves anything around it.
  box: { width: 116, height: TOUCH_MIN },
  full: { width: "100%" },
  strong: { height: TOUCH },
  fill: { ...StyleSheet.absoluteFill, borderRadius: radius.md },
  middle: { alignItems: "center", justifyContent: "center" },
  outline: { borderWidth: 1.5 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  // As wide as there is room for, on the narrowest cards too.
  side: { flex: 1, maxWidth: TOUCH, height: "100%", alignItems: "center", justifyContent: "center" },
});
