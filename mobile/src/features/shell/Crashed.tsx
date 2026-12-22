import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { noteCrash, sendCrash } from "@/lib/report";
import { useColors } from "@/theme";
import { EmptyState } from "@/ui";
import { RotateCcw } from "@/ui/icons";

/** A page that broke: says so, reports it, and offers the way back. The rest of the app keeps working. */
export function Crashed({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  const c = useColors();
  useEffect(() => {
    noteCrash(error);
    void sendCrash();
  }, [error]);
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <EmptyState icon={RotateCcw} title="That page stopped working" body="We've been told about it. Your cart is safe." action="Try again" onAction={() => void retry()} />
    </View>
  );
}

const styles = StyleSheet.create({ page: { flex: 1, justifyContent: "center" } });
