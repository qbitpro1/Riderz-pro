import type { ProductDetail } from "@contract";
import { StyleSheet, View } from "react-native";
import { rupees } from "@/lib/money";
import { space } from "@/theme";
import { Chip, Text } from "@/ui";

/** Fit it yourself, or have it fitted for the seller's price. Shown only when there is a price to pick. */
export function InstallChoice({ product: p, on, onPick }: { product: ProductDetail; on: boolean; onPick: (install: boolean) => void }) {
  const price = p.installation?.price;
  if (!price) return null;
  return (
    <View style={styles.group}>
      <Text variant="smallStrong" color="muted">
        Installation
      </Text>
      <View style={styles.chips}>
        <Chip label="Self installation" on={!on} onPress={() => onPick(false)} />
        <Chip label={`With installation +${rupees(price)}`} on={on} onPress={() => onPick(true)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
