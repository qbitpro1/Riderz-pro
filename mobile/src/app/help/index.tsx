import { useRouter } from "expo-router";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { useHelp, useTickets } from "@/api/account";
import { useConfig } from "@/api/queries";
import { day } from "@/features/orders/words";
import { Problem } from "@/features/shop/Problem";
import { useMe } from "@/stores/session";
import { radius, space, TOUCH_MIN, useColors } from "@/theme";
import { Button, Card, Pressable, Screen, Skeleton, Text } from "@/ui";
import { ChevronDown, MessageCircle, Phone } from "@/ui/icons";

export default function HelpScreen() {
  const c = useColors();
  const router = useRouter();
  const me = useMe();
  const help = useHelp();
  const tickets = useTickets();
  const support = useConfig().data?.support;
  const [open, setOpen] = useState<string | null>(null);
  const digits = support?.phone.replace(/\D/g, "");
  return (
    <Screen header>
      <View style={styles.buttons}>
        <Button title="Send us a message" icon={MessageCircle} full onPress={() => router.push(me ? "/help/message" : { pathname: "/sign-in", params: { next: "/help/message" } })} />
        {digits && (
          <View style={styles.pair}>
            <View style={styles.grow}>
              <Button title="Call" icon={Phone} kind="outline" full onPress={() => Linking.openURL(`tel:+${digits}`).catch(() => {})} />
            </View>
            <View style={styles.grow}>
              <Button title="WhatsApp" kind="outline" full onPress={() => Linking.openURL(`https://wa.me/${digits}`).catch(() => {})} />
            </View>
          </View>
        )}
      </View>
      {tickets.data && tickets.data.length > 0 && (
        <View style={styles.group}>
          <Text variant="heading" accessibilityRole="header">
            Your messages
          </Text>
          {tickets.data.map((t) => (
            <Card key={t.id} style={styles.tight}>
              <Text variant="small" color="dim">
                {day(t.createdAt)}
                {t.orderNumber ? ` · ${t.orderNumber}` : ""} · {t.status === "open" ? "Waiting for our reply" : "Answered"}
              </Text>
              <Text>{t.body}</Text>
              {t.reply && (
                <View style={[styles.reply, { borderLeftColor: c.good }]}>
                  <Text variant="smallStrong" color="good">
                    Riderzpro
                  </Text>
                  <Text>{t.reply}</Text>
                </View>
              )}
            </Card>
          ))}
        </View>
      )}
      {help.isError && !help.data ? (
        <Problem error={help.error} onRetry={help.refetch} />
      ) : !help.data ? (
        <Skeleton height={300} round={radius.lg} />
      ) : (
        <>
          {help.data.faq.map((g) => (
            <View key={g.title} style={styles.group}>
              <Text variant="heading" accessibilityRole="header">
                {g.title}
              </Text>
              <Card style={styles.list}>
                {g.items.map((f, i) => {
                  const on = open === f.q;
                  return (
                    <View key={f.q} style={i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
                      <Pressable onPress={() => setOpen(on ? null : f.q)} accessibilityLabel={f.q} accessibilityState={{ expanded: on }} style={styles.question}>
                        <Text variant="strong" style={styles.grow}>
                          {f.q}
                        </Text>
                        <View style={on && styles.turned}>
                          <ChevronDown size={18} color={c.dim} />
                        </View>
                      </Pressable>
                      {on && (
                        <Text color="muted" style={styles.answer}>
                          {f.a}
                        </Text>
                      )}
                    </View>
                  );
                })}
              </Card>
            </View>
          ))}
          <View style={styles.group}>
            <Text variant="heading" accessibilityRole="header">
              Policies
            </Text>
            {help.data.policies.map((p) => (
              <Pressable key={p.url} onPress={() => Linking.openURL(p.url).catch(() => {})} accessibilityRole="link" accessibilityLabel={p.title} style={styles.link}>
                <Text color="accent">{p.title}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  buttons: { gap: space.md },
  pair: { flexDirection: "row", gap: space.md },
  grow: { flex: 1 },
  group: { gap: space.md },
  tight: { gap: space.xs },
  reply: { borderLeftWidth: 2, paddingLeft: space.md, marginTop: space.sm },
  list: { paddingVertical: 0, gap: 0 },
  question: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 52, paddingVertical: space.sm },
  turned: { transform: [{ rotate: "180deg" }] },
  answer: { paddingBottom: space.lg },
  link: { minHeight: TOUCH_MIN, justifyContent: "center" },
});
