import { useRouter } from "expo-router";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useOrders } from "@/api/account";
import { Problem } from "@/features/shop/Problem";
import { day, ORDER_STATUS } from "@/features/orders/words";
import { rupees } from "@/lib/money";
import { useMe } from "@/stores/session";
import { radius, space, useColors } from "@/theme";
import { Card, EmptyState, Pressable, Skeleton, Text } from "@/ui";
import { Package } from "@/ui/icons";

/** Every order of this account, from the app and the website. */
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
        <Pressable onPress={() => router.push({ pathname: "/orders/[number]", params: { number: o.number } })} accessibilityLabel={`${o.firstItem}, ${ORDER_STATUS[o.status].text}, ${rupees(o.total)}`}>
        <Card style={styles.card}>
          <View style={styles.row}>
            <Text variant="strong" style={styles.grow} numberOfLines={2}>
              {o.firstItem}
            </Text>
            <Text variant="smallStrong" color={ORDER_STATUS[o.status].color}>
              {ORDER_STATUS[o.status].text}
            </Text>
          </View>
          <Text variant="small" color="muted">
            {[o.itemCount > 1 ? `${o.itemCount} items` : null, day(o.createdAt), rupees(o.total)].filter(Boolean).join(" · ")}
          </Text>
          <Text variant="small" color="dim">
            {o.number}
          </Text>
        </Card>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({ card: { gap: space.xs }, body: { padding: space.lg, gap: space.md }, row: { flexDirection: "row", gap: space.md }, grow: { flex: 1 } });
