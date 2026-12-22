import { StyleSheet, View } from "react-native";
import { space, useColors } from "@/theme";

/** Which of several slides or photos is showing. */
export function Dots({ count, at }: { count: number; at: number }) {
  const c = useColors();
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.dot, { backgroundColor: i === at ? c.text : c.raised }, i === at && styles.on]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "center", gap: space.xs + 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  on: { width: 18 },
});
