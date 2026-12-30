import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CartBar } from "@/features/cart/CartBar";
import { useCardActions } from "@/features/shop/actions";
import { ShopCard } from "@/features/shop/ShopCard";
import { useMe } from "@/stores/session";
import { useShopper } from "@/stores/shopper";
import { space, useColors } from "@/theme";
import { EmptyState } from "@/ui";
import { Heart } from "@/ui/icons";

export default function Wishlist() {
  const c = useColors();
  const router = useRouter();
  const { width: screen } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const wishes = useShopper((s) => s.wishes);
  const me = useMe();
  const actions = useCardActions();
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <FlashList
        data={wishes}
        numColumns={2}
        keyExtractor={(p) => p.lineId}
        contentContainerStyle={{ paddingHorizontal: space.lg - space.md / 2, paddingTop: space.md, paddingBottom: bottom + space.xl }}
        renderItem={({ item }) => (
          <View style={styles.cell}>
            <ShopCard product={item} width={(screen - space.lg * 2 - space.md) / 2} {...actions} />
          </View>
        )}
        ListEmptyComponent={
          me ? (
            <EmptyState icon={Heart} title="Nothing saved yet" body="Tap the heart on a product to keep it here." action="Browse products" onAction={() => router.navigate("/categories")} />
          ) : (
            <EmptyState icon={Heart} title="Sign in to see your wishlist" body="What you save is kept in your account, here and on the website." action="Sign in or create an account" onAction={() => router.push("/sign-in")} />
          )
        }
      />
      <CartBar bottom={bottom} />
    </View>
  );
}

const styles = StyleSheet.create({ page: { flex: 1 }, cell: { flex: 1, paddingHorizontal: space.md / 2 } });
