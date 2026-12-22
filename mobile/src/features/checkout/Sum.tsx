import { StyleSheet, View } from "react-native";
import { Text } from "@/ui";

/** One line of what it costs. */
export function Sum({ label, value, strong = false, good = false }: { label: string; value: string; strong?: boolean; good?: boolean }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant={strong ? "heading" : "body"} color={strong ? "text" : "muted"} style={styles.grow}>
        {label}
      </Text>
      <Text variant={strong ? "heading" : "strong"} color={good ? "good" : "text"}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: "row", alignItems: "center" }, grow: { flex: 1 } });
