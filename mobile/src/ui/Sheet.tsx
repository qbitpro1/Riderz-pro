import { BottomSheetBackdrop, BottomSheetFooter, BottomSheetHandle, BottomSheetModal, BottomSheetScrollView, BottomSheetView, type BottomSheetBackdropProps, type BottomSheetBackgroundProps, type BottomSheetFooterProps, type BottomSheetHandleProps } from "@gorhom/bottom-sheet";
import { useCallback, useState, type ReactNode, type Ref } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { radius, space, useColors } from "@/theme";
import { Text } from "./Text";

export type SheetRef = BottomSheetModal;

/** Slides up from the bottom, as tall as what is inside. Open it with `ref.current?.present()`. */
export function Sheet({ ref, title, children, long = false, footer }: { ref: Ref<BottomSheetModal>; title: string; children: ReactNode; /** May be taller than the screen: it scrolls. */ long?: boolean; /** Buttons that stay at the bottom while the rest scrolls. */ footer?: ReactNode }) {
  const c = useColors();
  const still = useReducedMotion();
  const { bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // Measured, because its buttons grow with the phone's text size.
  const [footHeight, setFootHeight] = useState(0);
  const Body = long ? BottomSheetScrollView : BottomSheetView;
  const inside = [styles.body, { paddingBottom: footer ? footHeight + space.lg : bottom + space.xl }];
  const foot = useCallback(
    (props: BottomSheetFooterProps) => (
      <BottomSheetFooter {...props}>
        <View onLayout={(e) => setFootHeight(Math.ceil(e.nativeEvent.layout.height))} style={[styles.foot, { paddingBottom: bottom + space.md, backgroundColor: c.surface, borderTopColor: c.line }]}>{footer}</View>
      </BottomSheetFooter>
    ),
    [footer, bottom, c.surface, c.line],
  );
  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={1} accessibilityLabel="Close" accessibilityHint="" style={[props.style, { backgroundColor: c.scrim }]} />,
    [c.scrim],
  );
  // The library's own two are announced as "adjustable", which they are not.
  const background = useCallback(({ style, pointerEvents }: BottomSheetBackgroundProps) => <View pointerEvents={pointerEvents} style={[style, { backgroundColor: c.surface, borderRadius: radius.lg + 4 }]} />, [c.surface]);
  const handle = useCallback(
    (props: BottomSheetHandleProps) => <BottomSheetHandle {...props} indicatorStyle={{ backgroundColor: c.dim, width: 36 }} accessible={false} accessibilityRole={null} accessibilityLabel={null} accessibilityHint={null} />,
    [c.dim],
  );
  return (
    <BottomSheetModal
      ref={ref}
      enableDynamicSizing
      maxDynamicContentSize={height * 0.85}
      animateOnMount={!still}
      backdropComponent={backdrop}
      footerComponent={footer ? foot : undefined}
      backgroundComponent={background}
      handleComponent={handle}
      // By default the whole sheet is one element, and VoiceOver can't reach anything inside it.
      accessible={false}
      accessibilityRole={null}
      accessibilityLabel={null}
    >
      <Body {...(long ? { contentContainerStyle: inside } : { style: inside })}>
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
        {children}
      </Body>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.lg },
  foot: { paddingHorizontal: space.lg, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth },
});
