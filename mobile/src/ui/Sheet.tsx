import { BottomSheetBackdrop, BottomSheetFooter, BottomSheetModal, BottomSheetScrollView, BottomSheetView, type BottomSheetBackdropProps, type BottomSheetFooterProps } from "@gorhom/bottom-sheet";
import { useCallback, type ReactNode, type Ref } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { radius, space, useColors } from "@/theme";
import { Text } from "./Text";

const FOOTER = 48 + space.md * 2 + space.lg;

export type SheetRef = BottomSheetModal;

/** Slides up from the bottom, as tall as what is inside. Open it with `ref.current?.present()`. */
export function Sheet({ ref, title, children, long = false, footer }: { ref: Ref<BottomSheetModal>; title: string; children: ReactNode; /** May be taller than the screen: it scrolls. */ long?: boolean; /** Buttons that stay at the bottom while the rest scrolls. */ footer?: ReactNode }) {
  const c = useColors();
  const still = useReducedMotion();
  const { bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const Body = long ? BottomSheetScrollView : BottomSheetView;
  const inside = [styles.body, { paddingBottom: bottom + (footer ? FOOTER : space.xl) }];
  const foot = useCallback(
    (props: BottomSheetFooterProps) => (
      <BottomSheetFooter {...props}>
        <View style={[styles.foot, { paddingBottom: bottom + space.md, backgroundColor: c.surface, borderTopColor: c.line }]}>{footer}</View>
      </BottomSheetFooter>
    ),
    [footer, bottom, c.surface, c.line],
  );
  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={1} style={[props.style, { backgroundColor: c.scrim }]} />,
    [c.scrim],
  );
  return (
    <BottomSheetModal
      ref={ref}
      enableDynamicSizing
      maxDynamicContentSize={height * 0.85}
      animateOnMount={!still}
      backdropComponent={backdrop}
      footerComponent={footer ? foot : undefined}
      backgroundStyle={{ backgroundColor: c.surface, borderRadius: radius.lg + 4 }}
      handleIndicatorStyle={{ backgroundColor: c.dim, width: 36 }}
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
