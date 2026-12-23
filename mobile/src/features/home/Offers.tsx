import type { Offer } from "@contract";
import { ScrollView, StyleSheet, View } from "react-native";
import { RowTitle } from "@/features/shop/ProductRow";
import { rupees } from "@/lib/money";
import { radius, space, useColors } from "@/theme";
import { Text } from "@/ui";
import { TicketPercent } from "@/ui/icons";

/** Running coupons, with the code to type at checkout. */
export function Offers({ title, offers }: { title: string; offers: Offer[] }) {
  const c = useColors();
  return (
    <View style={styles.wrap}>
      <RowTitle title={title} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {offers.map((o) => (
          <View key={o.code} accessible accessibilityLabel={`${o.title}. ${o.text}.${o.minOrder > 1 ? ` For orders over ${rupees(o.minOrder)}.` : ""} Code ${o.code}`} style={[styles.ticket, { backgroundColor: c.surface, borderColor: c.line }]}>
            <TicketPercent size={22} color={c.gold} />
            <View style={styles.words}>
              <Text variant="strong" numberOfLines={2}>
                {o.title}
              </Text>
              <Text variant="small" color="muted" numberOfLines={3}>
                {o.text}
                {o.minOrder > 1 ? ` · orders over ${rupees(o.minOrder)}` : ""}
              </Text>
              <View style={[styles.code, { borderColor: c.gold }]}>
                <Text variant="smallStrong" color="gold" selectable>
                  {o.code}
                </Text>
              </View>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  row: { paddingHorizontal: space.lg, gap: space.md },
  ticket: { width: 268, flexDirection: "row", gap: space.md, borderWidth: 1, borderRadius: radius.lg, padding: space.lg },
  words: { flex: 1, gap: space.xs },
  code: { alignSelf: "flex-start", borderWidth: 1, borderStyle: "dashed", borderRadius: radius.sm, paddingHorizontal: space.sm, paddingVertical: 2, marginTop: space.xs },
});
