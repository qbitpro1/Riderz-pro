import { Archivo_700Bold } from "@expo-google-fonts/archivo/700Bold";
import { Archivo_800ExtraBold } from "@expo-google-fonts/archivo/800ExtraBold";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { testScreensOn } from "@/lib/variant";
import { font, useColors } from "@/theme";
import { ToastProvider } from "@/ui";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const c = useColors();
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

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={styles.root}>
      <ToastProvider>
        <BottomSheetModalProvider>
          <StatusBar style="auto" />
          <Stack
            screenOptions={{
              headerShadowVisible: false,
              headerStyle: { backgroundColor: c.bg },
              headerTintColor: c.text,
              headerTitleStyle: { fontFamily: font.label, fontSize: 17 },
              headerBackButtonDisplayMode: "minimal",
              contentStyle: { backgroundColor: c.bg },
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            {/* Test screens. In the store version they don't exist: a link to one goes home. */}
            <Stack.Protected guard={testScreensOn}>
              <Stack.Screen name="dev/design" options={{ title: "Design system" }} />
              <Stack.Screen name="dev/grid" options={{ title: "500 products" }} />
              <Stack.Screen name="dev/payment" options={{ title: "Test payment" }} />
              <Stack.Screen name="dev/push" options={{ title: "Notifications" }} />
            </Stack.Protected>
          </Stack>
        </BottomSheetModalProvider>
      </ToastProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
