import type { ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { space, useColors } from "@/theme";

/** A scrolling page clear of the notch and the home bar. `header`: the page sits under a title bar. */
export function Screen({ children, header = false }: { children: ReactNode; header?: boolean }) {
  const c = useColors();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.body, { paddingTop: header ? space.lg : top + space.lg, paddingBottom: bottom + space.huge }]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ body: { paddingHorizontal: space.lg, gap: space.xl } });
