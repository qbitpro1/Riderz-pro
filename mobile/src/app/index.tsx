import { useRouter, type Href } from "expo-router";
import { Bell, ChevronRight, CreditCard, Gauge, Palette, type LucideIcon } from "@/ui/icons";
import { StyleSheet, View } from "react-native";
import { testScreensOn, variant } from "@/lib/variant";
import { space, useColors } from "@/theme";
import { Card, Logo, Pressable, Screen, Text } from "@/ui";

const TESTS: { href: Href; icon: LucideIcon; title: string; body: string }[] = [
  { href: "/dev/design", icon: Palette, title: "Design system", body: "Every button, price, card and sheet" },
  { href: "/dev/grid", icon: Gauge, title: "500 products", body: "Measures how smoothly a long list scrolls" },
  { href: "/dev/payment", icon: CreditCard, title: "Razorpay test payment", body: "Opens the real payment screen with a test key" },
  { href: "/dev/push", icon: Bell, title: "Notifications", body: "Permission, a test alert and this phone's address" },
];

/** Phase 1 home: proves the app is Riderzpro and opens the test screens. Phase 3 replaces it with the shop. */
export default function Home() {
  const c = useColors();
  const router = useRouter();
  return (
    <Screen>
      <Logo height={64} />
      <View style={styles.intro}>
        <Text variant="display" accessibilityRole="header">
          Parts that fit your car.
        </Text>
        <Text color="muted">The Riderzpro app is being built. Shopping arrives in a later phase.</Text>
      </View>
      {testScreensOn && (
        <Card style={styles.list}>
          {TESTS.map(({ href, icon: Icon, title, body }, i) => (
            <Pressable key={title} onPress={() => router.push(href)} accessibilityLabel={title} accessibilityHint={body} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
              <Icon size={22} color={c.accent} />
              <View style={styles.words}>
                <Text variant="strong">{title}</Text>
                <Text variant="small" color="muted">
                  {body}
                </Text>
              </View>
              <ChevronRight size={18} color={c.dim} />
            </Pressable>
          ))}
        </Card>
      )}
      {testScreensOn && (
        <Text variant="small" color="dim">
          {variant} version
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  list: { paddingVertical: 0, gap: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: space.lg, paddingVertical: space.lg },
  words: { flex: 1 },
});
