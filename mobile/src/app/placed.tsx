import { useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import Animated, { useReducedMotion, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useConfig } from "@/api/queries";
import { rupees } from "@/lib/money";
import { space, useColors } from "@/theme";
import { Button, Text } from "@/ui";
import { Check } from "@/ui/icons";

/** The moment it is done: the number, what was or will be paid, and what happens next. */
export default function Placed() {
  const c = useColors();
  const router = useRouter();
  const still = useReducedMotion();
  const { top, bottom } = useSafeAreaInsets();
  const { number, total, paid } = useLocalSearchParams<{ number: string; total?: string; paid?: string }>();
  const hours = useConfig().data?.delivery.dispatchHours;
  const amount = total ? rupees(Number(total)) : null;
  return (
    <View style={[styles.page, { backgroundColor: c.bg, paddingTop: top + space.huge, paddingBottom: bottom + space.lg }]}>
      <View style={styles.middle}>
        <Animated.View entering={still ? undefined : ZoomIn.springify().damping(12)} style={[styles.mark, { backgroundColor: c.goodBg }]}>
          <Check size={44} color={c.good} strokeWidth={3} />
        </Animated.View>
        <Text variant="display" center accessibilityRole="header">
          Order placed
        </Text>
        <Text variant="heading" center selectable>
          {number}
        </Text>
        <Text color="muted" center>
          {paid ? `${amount ? `${amount} paid. ` : "Paid. "}Your GST invoice comes with the order.` : amount ? `Pay ${amount} in cash when it arrives.` : "Pay in cash when it arrives."}
        </Text>
        {hours !== undefined && (
          <Text color="muted" center>
            It leaves us within {hours} hours.
          </Text>
        )}
      </View>
      <Button title="See my orders" full onPress={() => { router.dismissAll(); router.navigate("/orders"); }} />
      <Button title="Keep shopping" kind="outline" full onPress={() => { router.dismissAll(); router.navigate("/"); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: space.lg, gap: space.md },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md },
  mark: { width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center", marginBottom: space.md },
});
