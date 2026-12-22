import type { LucideIcon } from "./icons";
import { StyleSheet } from "react-native";
import { radius, TOUCH, useColors } from "@/theme";
import { Pressable } from "./Pressable";

/** A button with only an icon. `label` is what screen readers say, so it is required. */
export function IconButton({ icon: Icon, label, onPress, filled = false }: { icon: LucideIcon; label: string; onPress?: () => void; filled?: boolean }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={[styles.box, filled && { backgroundColor: c.surface }]}>
      <Icon size={22} color={c.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { width: TOUCH, height: TOUCH, borderRadius: radius.round, alignItems: "center", justifyContent: "center" },
});
