import { BottomSheetBackdrop, BottomSheetModal, BottomSheetView, type BottomSheetBackdropProps } from "@gorhom/bottom-sheet";
import { useCallback, type ReactNode, type Ref } from "react";
import { StyleSheet } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { radius, space, useColors } from "@/theme";
import { Text } from "./Text";

export type SheetRef = BottomSheetModal;

/** Slides up from the bottom, as tall as what is inside. Open it with `ref.current?.present()`. */
export function Sheet({ ref, title, children }: { ref: Ref<BottomSheetModal>; title: string; children: ReactNode }) {
  const c = useColors();
  const still = useReducedMotion();
  const { bottom } = useSafeAreaInsets();
  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={1} style={[props.style, { backgroundColor: c.scrim }]} />,
    [c.scrim],
  );
  return (
    <BottomSheetModal
      ref={ref}
      enableDynamicSizing
      animateOnMount={!still}
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: c.surface, borderRadius: radius.lg + 4 }}
      handleIndicatorStyle={{ backgroundColor: c.dim, width: 36 }}
    >
      <BottomSheetView style={[styles.body, { paddingBottom: bottom + space.xl }]}>
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
        {children}
      </BottomSheetView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({ body: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.lg } });
