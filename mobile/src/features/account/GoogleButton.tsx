import { ActivityIndicator, Platform, StyleSheet, useColorScheme, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { radius, space, TOUCH, useColors } from "@/theme";
import { Pressable, Text } from "@/ui";

/**
 * Google's rules, not our theme: these colours, this "G" at this size, these gaps
 * (https://developers.google.com/identity/branding-guidelines). Google Sans would add 2 MB to the app for
 * one button, so the lettering is Android's own Roboto Medium.
 */
const LOOK = {
  light: { fill: "#FFFFFF", edge: "#747775", text: "#1F1F1F" },
  dark: { fill: "#131314", edge: "#8E918F", text: "#E3E3E3" },
};
const G = [
  ["#4285F4", "M29.6 20.2273C29.6 19.5182 29.5364 18.8364 29.4182 18.1818H20V22.05H25.3818C25.15 23.3 24.4455 24.3591 23.3864 25.0682V27.5773H26.6182C28.5091 25.8364 29.6 23.2727 29.6 20.2273Z"],
  ["#34A853", "M20 30C22.7 30 24.9636 29.1045 26.6181 27.5773L23.3863 25.0682C22.4909 25.6682 21.3454 26.0227 20 26.0227C17.3954 26.0227 15.1909 24.2636 14.4045 21.9H11.0636V24.4909C12.7091 27.7591 16.0909 30 20 30Z"],
  ["#FBBC04", "M14.4045 21.9C14.2045 21.3 14.0909 20.6591 14.0909 20C14.0909 19.3409 14.2045 18.7 14.4045 18.1V15.5091H11.0636C10.3864 16.8591 10 18.3864 10 20C10 21.6136 10.3864 23.1409 11.0636 24.4909L14.4045 21.9Z"],
  ["#E94235", "M20 13.9773C21.4681 13.9773 22.7863 14.4818 23.8227 15.4727L26.6909 12.6045C24.9591 10.9909 22.6954 10 20 10C16.0909 10 12.7091 12.2409 11.0636 15.5091L14.4045 18.1C15.1909 15.7364 17.3954 13.9773 20 13.9773Z"],
] as const;

type Props = { onPress: () => void; busy: boolean; disabled: boolean; error: string | null };

export function GoogleButton({ onPress, busy, disabled, error }: Props) {
  const c = useColors();
  const look = useColorScheme() === "light" ? LOOK.light : LOOK.dark;
  return (
    <View style={styles.block}>
      <View style={styles.or} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.line, { backgroundColor: c.line }]} />
        <Text variant="small" color="muted">
          or
        </Text>
        <View style={[styles.line, { backgroundColor: c.line }]} />
      </View>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        faded={disabled && !busy}
        accessibilityLabel="Continue with Google"
        accessibilityState={{ disabled, busy }}
        style={[styles.button, { backgroundColor: look.fill, borderColor: look.edge }]}
      >
        <View style={[styles.row, busy && styles.hidden]}>
          <Svg width={20} height={20} viewBox="10 10 20 20">
            {G.map(([fill, d]) => (
              <Path key={fill} fill={fill} d={d} />
            ))}
          </Svg>
          <Text style={[styles.label, { color: look.text }]} numberOfLines={1}>
            Continue with Google
          </Text>
        </View>
        {busy && <ActivityIndicator color={look.text} style={StyleSheet.absoluteFill} />}
      </Pressable>
      {error && (
        <Text variant="small" color="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.lg },
  or: { flexDirection: "row", alignItems: "center", gap: space.md },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  button: { minHeight: TOUCH, paddingHorizontal: 12, borderWidth: 1, borderRadius: radius.md, alignItems: "center", justifyContent: "center", alignSelf: "stretch" },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  hidden: { opacity: 0 },
  label: { fontFamily: Platform.OS === "android" ? "sans-serif-medium" : undefined, fontWeight: "500", fontSize: 14, lineHeight: 20 },
});
