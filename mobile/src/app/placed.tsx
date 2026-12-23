import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import Animated, { useReducedMotion, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useConfig } from "@/api/queries";
import { turnOn, useUpdates } from "@/features/account/notifications";
import { rupees } from "@/lib/money";
import { space, useColors } from "@/theme";
import { Button, Text, useToast } from "@/ui";
import { Bell, Check } from "@/ui/icons";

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
      {/* Scrolls only when very large text needs it. */}
      <ScrollView style={styles.fill} contentContainerStyle={styles.middle} alwaysBounceVertical={false}>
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
      </ScrollView>
      <Ask />
      <Button title="Follow this order" full onPress={() => { router.dismissAll(); router.navigate("/orders"); router.push({ pathname: "/orders/[number]", params: { number } }); }} />
      <Button title="Keep shopping" kind="outline" full onPress={() => { router.dismissAll(); router.navigate("/"); }} />
    </View>
  );
}

/** Asked now, when the reason is clear, and never at first launch. */
function Ask() {
  const toast = useToast();
  const on = useUpdates((s) => s.on);
  const [asked, setAsked] = useState(false);
  if (on || asked || Platform.OS === "web") return null;
  return (
    <Button
      title="Tell me when it ships"
      icon={Bell}
      full
      onPress={() => {
        setAsked(true);
        void turnOn().then((r) => toast(r === "granted" ? "We'll tell you when it ships and when it arrives." : r === "failed" ? "We couldn't switch that on now. You can try again in Settings." : "No problem. You can switch it on later in Settings."));
      }}
    />
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: space.lg, gap: space.md },
  fill: { flex: 1 },
  middle: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: space.md },
  mark: { width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center", marginBottom: space.md },
});
