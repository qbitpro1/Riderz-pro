import type { ReactNode } from "react";
import { Pressable as NativePressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { motion } from "@/theme";

const AnimatedPressable = Animated.createAnimatedComponent(NativePressable);

type Props = Omit<PressableProps, "style" | "children"> & { style?: StyleProp<ViewStyle>; children?: ReactNode; /** Can't be used right now. Set here, because the press animation owns the opacity. */ faded?: boolean };

/** Anything that can be tapped: it gives slightly under the finger. The movement never waits for JavaScript. */
export function Pressable({ style, onPressIn, onPressOut, disabled, faded = false, ...rest }: Props) {
  const still = useReducedMotion();
  const pressed = useSharedValue(0);
  const full = faded ? 0.45 : 1;
  const animated = useAnimatedStyle(() => ({
    opacity: full * (still ? 1 - pressed.get() * 0.3 : 1),
    transform: [{ scale: still ? 1 : 1 - pressed.get() * (1 - motion.press) }],
  }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      disabled={disabled}
      {...rest}
      onPressIn={(e) => {
        pressed.set(withTiming(1, { duration: motion.fast }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        pressed.set(withTiming(0, { duration: motion.normal }));
        onPressOut?.(e);
      }}
      style={[style, animated]}
    />
  );
}
