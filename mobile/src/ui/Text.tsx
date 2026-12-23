import { Text as NativeText, type TextProps as NativeTextProps } from "react-native";
import { MAX_TEXT, type, useColors, type Colors, type TypeName } from "@/theme";

export type TextProps = NativeTextProps & { variant?: TypeName; color?: keyof Colors; center?: boolean };

/** Every piece of text in the app. Grows with the phone's font size, up to a point where layouts still hold. */
export function Text({ variant = "body", color = "text", center, style, ...rest }: TextProps) {
  const c = useColors();
  return <NativeText maxFontSizeMultiplier={MAX_TEXT} {...rest} style={[type[variant], { color: c[color] }, center && { textAlign: "center" }, style]} />;
}
