import { useState } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { font, radius, space, TOUCH, useColors } from "@/theme";
import { Text } from "./Text";

/** A labelled text box. An error replaces the hint and is read out. */
export function Input({ label, error, hint, onFocus, onBlur, ...rest }: Omit<TextInputProps, "style"> & { label: string; error?: string | null; hint?: string }) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text variant="smallStrong" color="muted">
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={c.dim}
        selectionColor={c.accent}
        maxFontSizeMultiplier={1.6}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, { color: c.text, backgroundColor: c.surface, borderColor: error ? c.danger : focused ? c.text : c.line }]}
      />
      {(error || hint) && (
        <Text variant="small" color={error ? "danger" : "dim"} accessibilityLiveRegion={error ? "polite" : "none"}>
          {error || hint}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs + 2 },
  // 16 or larger: iOS zooms the page into smaller text boxes on the web preview.
  input: { minHeight: TOUCH + 2, paddingVertical: space.md, paddingHorizontal: space.lg, borderRadius: radius.md, borderWidth: 1, fontFamily: font.body, fontSize: 16 },
});
