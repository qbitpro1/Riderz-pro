import { useRouter } from "expo-router";
import { EmptyState, Screen, Text } from "@/ui";
import { Package } from "@/ui/icons";

/** Filled in phase 5. Until then it says plainly that there is nothing here. */
export default function Orders() {
  const router = useRouter();
  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        Orders
      </Text>
      <EmptyState icon={Package} title="No orders yet" body="When you place an order in the app, you can follow it here." action="Start shopping" onAction={() => router.navigate("/")} />
    </Screen>
  );
}
