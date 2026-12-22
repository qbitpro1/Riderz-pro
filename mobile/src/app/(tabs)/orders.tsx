import type { OrderSummary } from "@contract";
import { useRouter } from "expo-router";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useOrders } from "@/api/account";
import { Problem } from "@/features/shop/Problem";
import { rupees } from "@/lib/money";
import { useMe } from "@/stores/session";
import { radius, space, useColors, type Colors } from "@/theme";
import { Card, EmptyState, Skeleton, Text } from "@/ui";
import { Package } from "@/ui/icons";

const STATUS: Record<OrderSummary["status"], { text: string; color: keyof Colors }> = {
  placed: { text: "Placed", color: "gold" },
  confirmed: { text: "Confirmed", color: "good" },
  completed: { text: "Delivered", color: "good" },
  cancelled: { text: "Cancelled", color: "danger" },
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

/** Every order of this account, from the app and the website. Opening one comes in phase 5. */
export default function Orders() {
  const c = useColors();
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  const me = useMe();
  const orders = useOrders();
  return (
    <FlatList
      style={{ backgroundColor: c.bg, marginTop: top }}
      contentContainerStyle={styles.body}
      data={me ? orders.data : []}
      keyExtractor={(o) => o.number}
      refreshControl={me ? <RefreshControl refreshing={orders.isRefetching} onRefresh={() => void orders.refetch()} tintColor={c.dim} /> : undefined}
      ListHeaderComponent={
        <Text variant="title" accessibilityRole="header">
          Orders
        </Text>
      }
      ListEmptyComponent={
        !me ? (
          <EmptyState icon={Package} title="Sign in to see your orders" body="Orders from the website show here too." action="Sign in" onAction={() => router.push("/sign-in")} />
        ) : orders.isError ? (
          <Problem error={orders.error} onRetry={orders.refetch} />
        ) : orders.isPending ? (
          <Skeleton height={92} round={radius.lg} />
        ) : (
          <EmptyState icon={Package} title="No orders yet" body="When you place an order, you can follow it here." action="Start shopping" onAction={() => router.navigate("/")} />
        )
      }
      renderItem={({ item: o }) => (
        <Card>
          <View style={styles.row}>
            <Text variant="strong" style={styles.grow} numberOfLines={1}>
              {o.firstItem}
            </Text>
            <Text variant="smallStrong" color={STATUS[o.status].color}>
              {STATUS[o.status].text}
            </Text>
          </View>
          <Text variant="small" color="muted">
            {[o.itemCount > 1 ? `${o.itemCount} items` : null, day(o.createdAt), rupees(o.total)].filter(Boolean).join(" · ")}
          </Text>
          <Text variant="small" color="dim" selectable>
            {o.number}
          </Text>
        </Card>
      )}
    />
  );
}

const styles = StyleSheet.create({ body: { padding: space.lg, gap: space.md }, row: { flexDirection: "row", gap: space.md }, grow: { flex: 1 } });
