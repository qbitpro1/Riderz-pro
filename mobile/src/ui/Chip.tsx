import { StyleSheet } from "react-native";
import { radius, space, useColors } from "@/theme";
import { Pressable } from "./Pressable";
import { Text } from "./Text";

/** A filter or choice that is on or off. */
export function Chip({ label, on = false, onPress }: { label: string; on?: boolean; onPress?: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      style={[styles.chip, { backgroundColor: on ? c.primary : c.surface, borderColor: on ? c.primary : c.line }]}
    >
      <Text variant="smallStrong" style={{ color: on ? c.onPrimary : c.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: 40, paddingHorizontal: space.lg, borderRadius: radius.round, borderWidth: 1, justifyContent: "center" },
});
