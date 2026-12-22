import { StyleSheet, View } from "react-native";
import { percentOff, rupees } from "@/lib/money";
import { space } from "@/theme";
import { Text } from "./Text";

/** Selling price, with MRP struck through and the saving only when there really is one. */
export function Price({ price, mrp, size = "md" }: { price: number; mrp?: number | null; size?: "md" | "lg" }) {
  const off = percentOff(price, mrp);
  const said = off ? `${rupees(price)}, ${off} percent off MRP ${rupees(mrp!)}` : rupees(price);
  return (
    <View style={styles.row} accessible accessibilityLabel={said}>
      <Text variant={size === "lg" ? "title" : "heading"}>{rupees(price)}</Text>
      {off !== null && (
        <>
          <Text variant="small" color="dim" style={styles.struck}>
            {rupees(mrp!)}
          </Text>
          <Text variant="smallStrong" color="good">
            {off}% off
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: space.xs + 2 },
  struck: { textDecorationLine: "line-through" },
});
