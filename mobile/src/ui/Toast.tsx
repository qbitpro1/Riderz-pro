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
const SHOWN_MS = 3500;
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
    const t = setTimeout(() => setMessage(null), SHOWN_MS);
    return () => clearTimeout(t);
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
          <Text variant="strong" style={[styles.text, { color: c.onPrimary }]} numberOfLines={3}>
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
