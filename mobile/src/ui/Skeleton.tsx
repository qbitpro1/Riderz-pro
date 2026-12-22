import { useEffect } from "react";
import type { DimensionValue } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { radius, useColors } from "@/theme";

/** The shape of something still loading. It breathes, unless the phone asks for less movement. */
export function Skeleton({ width = "100%", height, round = radius.sm }: { width?: DimensionValue; height: number; round?: number }) {
  const c = useColors();
  const still = useReducedMotion();
  const glow = useSharedValue(0.55);
  useEffect(() => {
    if (still) return;
    glow.set(withRepeat(withTiming(1, { duration: 800, easing: Easing.inOut(Easing.ease) }), -1, true));
    return () => cancelAnimation(glow);
  }, [glow, still]);
  const style = useAnimatedStyle(() => ({ opacity: glow.get() }));
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ width, height, borderRadius: round, backgroundColor: c.raised }, style]} />;
}
