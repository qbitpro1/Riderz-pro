import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { motion, radius, space, useColors } from "@/theme";
import { Pressable } from "./Pressable";
import { Text } from "./Text";

type Message = { id: number; text: string; action?: { label: string; onPress: () => void } };
type Show = (text: string, action?: Message["action"]) => void;

const ToastContext = createContext<Show | null>(null);
/** Long enough to read it, and with a screen reader to hear it and still reach its button. */
const shownFor = (m: Message, reader: boolean) => Math.min(9000, Math.max(3500, 1500 + m.text.length * 60)) * (reader ? (m.action ? 3 : 1.5) : 1);
/** Above the tab bar and the cart bar. */
const CLEAR = 144;

/** One short message at the bottom, gone by itself. `action` is for "Undo". */
export function ToastProvider({ children }: { children: ReactNode }) {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const [message, setMessage] = useState<Message | null>(null);
  const next = useRef(1);

  const show = useCallback<Show>((text, action) => {
    setMessage({ id: next.current++, text, action });
    AccessibilityInfo.announceForAccessibility(text);
  }, []);

  useEffect(() => {
    if (!message) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    let here = true;
    const hide = (reader: boolean) => {
      if (here) t = setTimeout(() => setMessage(null), shownFor(message, reader));
    };
    AccessibilityInfo.isScreenReaderEnabled().then(hide, () => hide(false));
    return () => {
      here = false;
      clearTimeout(t);
    };
  }, [message]);

  const value = useMemo(() => show, [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {message && (
        <Animated.View
          key={message.id}
          entering={FadeInDown.duration(motion.normal)}
          exiting={FadeOutDown.duration(motion.fast)}
          style={[styles.toast, { bottom: bottom + CLEAR, backgroundColor: c.primary }]}
        >
          <Text variant="strong" style={[styles.text, { color: c.onPrimary }]} numberOfLines={7}>
            {message.text}
          </Text>
          {message.action && (
            <Pressable
              hitSlop={12}
              accessibilityLabel={message.action.label}
              onPress={() => {
                message.action?.onPress();
                setMessage(null);
              }}
            >
              <Text variant="button" style={[styles.action, { color: c.onPrimary }]}>
                {message.action.label}
              </Text>
            </Pressable>
          )}
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): Show {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast needs <ToastProvider>");
  return show;
}

const styles = StyleSheet.create({
  toast: { position: "absolute", left: space.lg, right: space.lg, flexDirection: "row", alignItems: "center", gap: space.lg, paddingVertical: space.md + 2, paddingHorizontal: space.lg, borderRadius: radius.md },
  text: { flex: 1 },
  action: { textDecorationLine: "underline" },
});
