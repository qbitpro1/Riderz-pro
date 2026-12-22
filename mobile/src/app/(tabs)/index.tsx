import type { AppLink, Category, HomeSection } from "@contract";
import { useRouter } from "expo-router";
import { memo, useCallback } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useConfig, useHome } from "@/api/queries";
import { Banners } from "@/features/home/Banners";
import { CategoryGrid } from "@/features/home/CategoryGrid";
import { Offers } from "@/features/home/Offers";
import { HomeSkeleton } from "@/features/home/HomeSkeleton";
import { CarPill } from "@/features/car/CarPill";
import { Problem } from "@/features/shop/Problem";
import { ProductRow } from "@/features/shop/ProductRow";
import { useCarSlug, useShopper } from "@/stores/shopper";
import { radius, space, TOUCH, useColors } from "@/theme";
import { Logo, Pressable, Text } from "@/ui";
import { Search } from "@/ui/icons";

export default function Home() {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  const router = useRouter();
  const home = useHome(useCarSlug());
  const config = useConfig();
  const recent = useShopper((s) => s.recent);
  const notice = config.data?.notice;

  const open = useCallback(
    (link: AppLink) => {
      if (link.to === "category") router.push({ pathname: "/shop", params: { category: link.category, ...(link.group ? { group: link.group } : {}) } });
      else if (link.to === "search") router.push({ pathname: "/shop", params: { q: link.q } });
      else if (link.to === "product") router.push({ pathname: "/product/[slug]", params: { slug: link.slug, ...(link.seller ? { seller: link.seller } : {}) } });
      // Offers are a row on this very screen.
    },
    [router],
  );
  const openCategory = useCallback((k: Category) => router.navigate({ pathname: "/categories", params: { open: k.slug } }), [router]);

  return (
    <ScrollView
      // Room for the notch is outside the page, so the search box sticks below it.
      style={{ backgroundColor: c.bg, marginTop: top }}
      stickyHeaderIndices={[1]}
      contentContainerStyle={{ paddingBottom: space.xxl }}
      refreshControl={
        <RefreshControl
          refreshing={home.isRefetching && !home.isPlaceholderData}
          onRefresh={() => {
            home.refetch();
            config.refetch();
          }}
          tintColor={c.dim}
        />
      }
    >
      <View style={styles.head}>
        <Logo height={40} />
        <CarPill />
      </View>
      {/* Stays in reach while the page scrolls under it. */}
      <View style={[styles.stick, { backgroundColor: c.bg }]}>
        <Pressable onPress={() => router.navigate({ pathname: "/search", params: { type: String(Date.now()) } })} accessibilityRole="search" accessibilityLabel="Search products" style={[styles.search, { backgroundColor: c.surface, borderColor: c.line }]}>
          <Search size={19} color={c.muted} />
          <Text color="dim" numberOfLines={1} style={styles.hint}>Search covers, mats, speakers…</Text>
        </Pressable>
      </View>
      <View style={styles.body}>
        {notice && (
          <View style={[styles.notice, { borderColor: c.gold }]}>
            <Text variant="smallStrong" color="gold">
              {notice}
            </Text>
          </View>
        )}
        {home.data ? (
          <>
            {home.data.map((s) => (
              <Section key={s.type === "products" ? s.id : s.type} section={s} onLink={open} onCategory={openCategory} />
            ))}
            {recent.length > 0 && <ProductRow title="Seen recently" products={recent} />}
          </>
        ) : home.isError ? (
          <Problem error={home.error} onRetry={home.refetch} />
        ) : (
          <HomeSkeleton />
        )}
      </View>
    </ScrollView>
  );
}

const Section = memo(function Section({ section: s, onLink, onCategory }: { section: HomeSection; onLink: (l: AppLink) => void; onCategory: (c: Category) => void }) {
  const more = s.type === "products" ? s.more : null;
  switch (s.type) {
    case "banners":
      return <Banners banners={s.banners} onOpen={onLink} />;
    case "categories":
      return <CategoryGrid title={s.title} categories={s.categories} onOpen={onCategory} />;
    case "products":
      return <ProductRow title={s.title} products={s.products} onMore={more ? () => onLink(more) : undefined} />;
    case "offers":
      return <Offers title={s.title} offers={s.offers} />;
    default:
      // A section this version of the app doesn't know yet.
      return null;
  }
});

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md, paddingHorizontal: space.lg, paddingTop: space.sm },
  stick: { paddingHorizontal: space.lg, paddingVertical: space.md },
  search: { minHeight: TOUCH, borderRadius: radius.lg, borderWidth: 1, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", gap: space.md },
  hint: { flex: 1 },
  body: { gap: space.xl + 4 },
  notice: { marginHorizontal: space.lg, borderWidth: 1, borderRadius: radius.md, padding: space.md },
});
