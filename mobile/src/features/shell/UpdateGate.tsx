import Constants from "expo-constants";
import type { ReactNode } from "react";
import { Linking, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useConfig } from "@/api/queries";
import { isTooOld } from "@/lib/version";
import { space, useColors } from "@/theme";
import { Button, Logo, Text } from "@/ui";

const ID = Constants.expoConfig?.android?.package ?? "com.riderzpro.app";
const STORE = Platform.OS === "ios" ? "https://apps.apple.com/search?term=riderzpro" : `https://play.google.com/store/apps/details?id=${ID}`;

/** Shown only when the server can no longer work with this version. The cart waits for the new one. */
export function UpdateGate({ children }: { children: ReactNode }) {
  const c = useColors();
  const { top, bottom } = useSafeAreaInsets();
  const oldest = useConfig().data?.minVersion;
  if (!oldest || !isTooOld(Constants.expoConfig?.version ?? "0.0.0", oldest)) return children;
  return (
    <View style={[styles.page, { backgroundColor: c.bg, paddingTop: top + space.huge, paddingBottom: bottom + space.lg }]}>
      <ScrollView contentContainerStyle={styles.middle} alwaysBounceVertical={false}>
        <Logo height={56} />
        <Text variant="title" center accessibilityRole="header">
          Please update Riderzpro
        </Text>
        <Text color="muted" center>
          This version is too old to order with. The new one takes a moment, and your cart stays where it is.
        </Text>
      </ScrollView>
      <Button title="Update" full onPress={() => Linking.openURL(STORE).catch(() => {})} />
    </View>
  );
}

const styles = StyleSheet.create({ page: { flex: 1, paddingHorizontal: space.xl }, middle: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: space.lg } });
