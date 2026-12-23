import { StyleSheet } from "react-native";
import { radius, space, TOUCH_MIN, useColors } from "@/theme";
import { Pressable } from "./Pressable";
import { Text } from "./Text";

/** A filter or choice that is on or off. */
export function Chip({ label, on = false, onPress }: { label: string; on?: boolean; /** Left out: it is shown, but can't be picked. */ onPress?: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      faded={!onPress}
      accessibilityLabel={label}
      accessibilityState={{ selected: on, disabled: !onPress }}
      style={[styles.chip, { backgroundColor: on ? c.primary : c.surface, borderColor: on ? c.primary : c.line }]}
    >
      <Text variant="smallStrong" style={{ color: on ? c.onPrimary : c.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: TOUCH_MIN, paddingHorizontal: space.lg, paddingVertical: space.xs, borderRadius: radius.round, borderWidth: 1, justifyContent: "center" },
});
