import { BottomTabBar, Tabs } from "expo-router/js-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CartBar } from "@/features/cart/CartBar";
import { font, useColors } from "@/theme";
import { House, LayoutGrid, Package, Search, User, type LucideIcon } from "@/ui/icons";

const icon = (Icon: LucideIcon) =>
  function TabIcon({ focused }: { focused: boolean }) {
    const c = useColors();
    return <Icon size={22} color={focused ? c.text : c.dim} strokeWidth={focused ? 2.5 : 2} />;
  };

export default function TabsLayout() {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      // The cart bar sits right above the tabs, on every one of them.
      tabBar={(props) => (
        <>
          <CartBar />
          <BottomTabBar {...props} />
        </>
      )}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: c.bg },
        tabBarActiveTintColor: c.text,
        tabBarInactiveTintColor: c.dim,
        tabBarStyle: { backgroundColor: c.bg, borderTopColor: c.line, height: 60 + bottom, paddingTop: 4 },
        // Fits "Categories" on the narrowest phones; the labels also stay this size with large text.
        tabBarLabelStyle: { fontFamily: font.strong, fontSize: 10 },
        tabBarAllowFontScaling: false,
        tabBarItemStyle: { paddingHorizontal: 0 },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon(House) }} />
      <Tabs.Screen name="categories" options={{ title: "Categories", tabBarIcon: icon(LayoutGrid) }} />
      <Tabs.Screen name="search" options={{ title: "Search", tabBarIcon: icon(Search) }} />
      <Tabs.Screen name="orders" options={{ title: "Orders", tabBarIcon: icon(Package) }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: icon(User) }} />
    </Tabs>
  );
}
