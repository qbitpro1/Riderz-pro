import type { LucideIcon } from "./icons";
import { StyleSheet, View } from "react-native";
import { space, useColors } from "@/theme";
import { Button } from "./Button";
import { Text } from "./Text";

/** Nothing here, or something went wrong: says so in plain words and offers the next step. */
export function EmptyState({ icon: Icon, title, body, action, onAction }: { icon: LucideIcon; title: string; body?: string; action?: string; onAction?: () => void }) {
  const c = useColors();
  return (
    <View style={styles.box}>
      <Icon size={36} color={c.dim} />
      <Text variant="heading" center accessibilityRole="header" accessibilityLiveRegion="polite">
        {title}
      </Text>
      {body && (
        <Text color="muted" center>
          {body}
        </Text>
      )}
      {action && (
        <View style={styles.action}>
          <Button title={action} onPress={onAction} kind="outline" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", gap: space.sm, paddingVertical: space.xxl, paddingHorizontal: space.xl },
  action: { marginTop: space.sm },
});
