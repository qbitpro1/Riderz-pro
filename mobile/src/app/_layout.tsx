import { Archivo_700Bold } from "@expo-google-fonts/archivo/700Bold";
import { Archivo_800ExtraBold } from "@expo-google-fonts/archivo/800ExtraBold";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { focusManager } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { useReducedMotion } from "react-native-reanimated";
import { AppState, Platform, StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { persistOptions } from "@/api/persist";
import { queryClient } from "@/api/queries";
import { useNotifications } from "@/features/account/notifications";
import { UpdateGate } from "@/features/shell/UpdateGate";
import { useAccountSync } from "@/features/account/sync";
import { nowOn, startReporting } from "@/lib/report";
import { testScreensOn } from "@/lib/variant";
import { flushSaved } from "@/stores/saved";
import { font, useColors } from "@/theme";
import { ToastProvider } from "@/ui";

export { Crashed as ErrorBoundary } from "@/features/shell/Crashed";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const c = useColors();
  const still = useReducedMotion();
  const [loaded, fontError] = useFonts({ Archivo_700Bold, Archivo_800ExtraBold, Inter_400Regular, Inter_600SemiBold });
  // A font that fails to load must not keep the shopper on the splash screen.
  const ready = loaded || fontError !== null;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  // The window behind the screens, seen for a moment while pages slide or the keyboard moves.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
  }, [c.bg]);

  useAccountSync();
  useNotifications();
  useEffect(() => startReporting(), []);
  const pattern = useSegments().join("/");
  useEffect(() => nowOn(`/${pattern}`), [pattern]);
  // Coming back to the app refreshes what is on screen; leaving it writes the cart to the phone.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (Platform.OS !== "web") focusManager.setFocused(state === "active");
      if (state !== "active") flushSaved();
    });
    return () => sub.remove();
  }, []);

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={styles.root}>
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
      <ToastProvider>
        <BottomSheetModalProvider>
          <StatusBar style="auto" />
          <UpdateGate>
          <Stack
            screenOptions={{
              // Pages fade instead of sliding when the phone asks for less movement.
              animation: still ? "fade" : "default",
              headerShadowVisible: false,
              headerStyle: { backgroundColor: c.bg },
              headerTintColor: c.text,
              headerTitleStyle: { fontFamily: font.label, fontSize: 17 },
              headerBackButtonDisplayMode: "minimal",
              contentStyle: { backgroundColor: c.bg },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="product/[slug]" options={{ headerShown: false }} />
            <Stack.Screen name="product/photos" options={{ headerShown: false, presentation: "fullScreenModal", animation: "fade" }} />
            <Stack.Screen name="shop" options={{ title: "" }} />
            <Stack.Screen name="cart" options={{ title: "Cart" }} />
            <Stack.Screen name="checkout" options={{ title: "Checkout" }} />
            <Stack.Screen name="orders/[number]" options={{ title: "Order" }} />
            <Stack.Screen name="orders/invoice" options={{ title: "Invoice" }} />
            <Stack.Screen name="account/settings" options={{ title: "Settings" }} />
            <Stack.Screen name="help/index" options={{ title: "Help" }} />
            <Stack.Screen name="help/message" options={{ title: "Message us" }} />
            <Stack.Screen name="address" options={{ title: "Delivery address" }} />
            <Stack.Screen name="addresses" options={{ title: "Addresses" }} />
            <Stack.Screen name="sign-in" options={{ headerShown: false, presentation: "modal" }} />
            {/* No swiping back into a checkout that is finished. */}
            <Stack.Screen name="placed" options={{ headerShown: false, gestureEnabled: false, animation: "fade" }} />
            <Stack.Screen name="wishlist" options={{ title: "Wishlist" }} />
            <Stack.Screen name="car" options={{ headerShown: false, presentation: "modal" }} />
            {/* Test screens. In the store version they don't exist: a link to one goes home. */}
            <Stack.Protected guard={testScreensOn}>
              <Stack.Screen name="dev/design" options={{ title: "Design system" }} />
              <Stack.Screen name="dev/grid" options={{ title: "500 products" }} />
              <Stack.Screen name="dev/payment" options={{ title: "Test payment" }} />
              <Stack.Screen name="dev/push" options={{ title: "Notifications" }} />
            </Stack.Protected>
          </Stack>
          </UpdateGate>
        </BottomSheetModalProvider>
      </ToastProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
