import type { AppImage } from "@contract";
import { StyleSheet, useWindowDimensions } from "react-native";
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { motion } from "@/theme";
import { Photo } from "@/ui";

const MAX = 4;
const DOUBLE_TAP = 2.5;

/** One photo, full screen: pinch or double tap to zoom, then move it around with one finger. */
export function ZoomPhoto({ image, zoomed, onZoom }: { image: AppImage; zoomed: boolean; onZoom: (on: boolean) => void }) {
  const { width, height } = useWindowDimensions();
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);

  /** Never further than the photo's own edge. */
  const hold = (v: number, size: number, s: number) => {
    "worklet";
    const room = (size * (s - 1)) / 2;
    return Math.max(-room, Math.min(room, v));
  };
  const settle = (s: number) => {
    "worklet";
    const to = s < 1.1 ? 1 : Math.min(MAX, s);
    scale.set(withTiming(to, { duration: motion.normal }));
    x.set(withTiming(to === 1 ? 0 : hold(x.get(), width, to), { duration: motion.normal }));
    y.set(withTiming(to === 1 ? 0 : hold(y.get(), height, to), { duration: motion.normal }));
    return to > 1;
  };

  const pinch = usePinchGesture({
    onUpdate: (e) => {
      "worklet";
      scale.set(Math.max(0.8, Math.min(MAX + 1, scale.get() * e.scaleChange)));
    },
    onDeactivate: () => {
      "worklet";
      scheduleOnRN(onZoom, settle(scale.get()));
    },
  });
  const pan = usePanGesture({
    // Only when zoomed: otherwise a sideways swipe goes to the next photo.
    enabled: zoomed,
    onUpdate: (e) => {
      "worklet";
      x.set(hold(x.get() + e.changeX, width, scale.get()));
      y.set(hold(y.get() + e.changeY, height, scale.get()));
    },
  });
  const twice = useTapGesture({
    numberOfTaps: 2,
    onActivate: () => {
      "worklet";
      scheduleOnRN(onZoom, settle(scale.get() > 1 ? 1 : DOUBLE_TAP));
    },
  });
  const all = useSimultaneousGestures(pinch, pan, twice);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }] }));

  return (
    <GestureDetector gesture={all}>
      <Animated.View style={[{ width, height }, styles.middle, style]}>
        <Photo image={image} width={width * 1.5} previewWidth={width} contentFit="contain" style={StyleSheet.absoluteFill} accessible accessibilityLabel={image.alt} />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ middle: { alignItems: "center", justifyContent: "center" } });
