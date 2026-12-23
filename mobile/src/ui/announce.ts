import { useEffect } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/**
 * Has a screen reader say something that appeared on the page, such as an error. Android does it itself
 * for a view with `accessibilityLiveRegion`; iOS has no such thing.
 */
export function useAnnounce(text: string | null | undefined): void {
  useEffect(() => {
    if (text && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
}
