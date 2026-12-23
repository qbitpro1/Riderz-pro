import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { refreshTickets, useHelp } from "@/api/account";
import { api, ApiFailure } from "@/api/client";
import { mobileOf } from "@/features/account/identify";
import { haptic } from "@/lib/haptics";
import { useMe } from "@/stores/session";
import { space } from "@/theme";
import { Button, Chip, Input, Screen, Text, useAnnounce, useToast } from "@/ui";

export default function MessageScreen() {
  const router = useRouter();
  const toast = useToast();
  const me = useMe();
  const { order } = useLocalSearchParams<{ order?: string }>();
  const topics = useHelp().data?.topics ?? [];
  const [topic, setTopic] = useState(order ? "order" : "");
  const [mobile, setMobile] = useState(me?.mobile ?? "");
  const [body, setBody] = useState("");
  const [errors, setErrors] = useState<{ topic?: string; mobile?: string; body?: string }>({});
  const [busy, setBusy] = useState(false);
  useAnnounce(errors.topic);

  const send = async () => {
    const wrong = { ...(topic ? {} : { topic: "Pick what it's about" }), ...(mobileOf(mobile) ? {} : { mobile: "Enter a 10-digit mobile number" }), ...(body.trim().length < 10 ? { body: "Tell us a little more (10 characters or more)" } : {}) };
    setErrors(wrong);
    if (Object.keys(wrong).length) return haptic.error();
    setBusy(true);
    try {
      await api("/me/tickets", { method: "POST", body: { name: me?.name ?? "Customer", mobile: mobileOf(mobile), ...(me?.email ? { email: me.email } : {}), ...(order ? { orderNumber: order } : {}), topic, body: body.trim() } });
      await refreshTickets();
      haptic.success();
      toast("Sent. Our reply shows under Help.");
      router.back();
    } catch (err) {
      haptic.error();
      if (err instanceof ApiFailure && Object.keys(err.fields).length) setErrors(err.fields);
      else toast(err instanceof ApiFailure ? err.message : "Couldn't send it. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header>
      {order && <Text color="muted">About order {order}</Text>}
      <View style={styles.group}>
        <Text variant="smallStrong" color="muted">
          What is it about?
        </Text>
        <View style={styles.chips}>
          {topics.map((t) => (
            <Chip key={t.value} label={t.label} on={topic === t.value} onPress={() => setTopic(t.value)} />
          ))}
        </View>
        {errors.topic && (
          <Text variant="small" color="danger" accessibilityLiveRegion="polite">
            {errors.topic}
          </Text>
        )}
      </View>
      <Input label="Your message" value={body} onChangeText={setBody} multiline maxLength={2000} error={errors.body} />
      <Input label="Mobile number" value={mobile} onChangeText={setMobile} keyboardType="phone-pad" error={errors.mobile} />
      <Button title="Send" full busy={busy} onPress={() => void send()} />
    </Screen>
  );
}

const styles = StyleSheet.create({ group: { gap: space.sm }, chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm } });
