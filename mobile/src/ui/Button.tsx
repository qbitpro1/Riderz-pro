import type { LucideIcon } from "./icons";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { radius, space, TOUCH, useColors, type Colors } from "@/theme";
import { Pressable } from "./Pressable";
import { Text } from "./Text";

type Kind = "primary" | "accent" | "outline" | "ghost";
const LOOK: Record<Kind, { bg?: keyof Colors; fg: keyof Colors; border?: boolean }> = {
  primary: { bg: "primary", fg: "onPrimary" },
  /** Only for the one action that moves an order forward. */
  accent: { bg: "accent", fg: "onAccent" },
  outline: { fg: "text", border: true },
  ghost: { fg: "accent" },
};

type Props = {
  title: string;
  onPress?: () => void;
  kind?: Kind;
  icon?: LucideIcon;
  /** Shows a spinner and ignores taps, so nothing is sent twice. */
  busy?: boolean;
  disabled?: boolean;
  full?: boolean;
  accessibilityHint?: string;
};

export function Button({ title, onPress, kind = "primary", icon: Icon, busy = false, disabled = false, full = false, accessibilityHint }: Props) {
  const c = useColors();
  const look = LOOK[kind];
  const fg = c[look.fg];
  const off = disabled || busy;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      faded={disabled && !busy}
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: off, busy }}
      style={[styles.button, look.bg && { backgroundColor: c[look.bg] }, look.border && { borderWidth: 1, borderColor: c.dim }, full && styles.full]}
    >
      {/* The label keeps its place while busy, so the button never changes size. */}
      <View style={[styles.row, busy && styles.hidden]}>
        {Icon && <Icon size={18} color={fg} />}
        <Text variant="button" center style={[styles.label, { color: fg }]}>
          {title}
        </Text>
      </View>
      {busy && <ActivityIndicator color={fg} style={StyleSheet.absoluteFill} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Taller when a long label needs two lines, never cut off.
  button: { minHeight: TOUCH, paddingVertical: space.sm, paddingHorizontal: space.xl, borderRadius: radius.md, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" },
  full: { alignSelf: "stretch" },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  label: { flexShrink: 1 },
  hidden: { opacity: 0 },
});
