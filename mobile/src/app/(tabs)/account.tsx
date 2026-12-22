import { useRouter, type Href } from "expo-router";
import { Linking, StyleSheet, View } from "react-native";
import { api } from "@/api/client";
import { useConfig } from "@/api/queries";
import { testScreensOn, variant } from "@/lib/variant";
import { useMe, useSession } from "@/stores/session";
import { useShopper } from "@/stores/shopper";
import { space, useColors } from "@/theme";
import { Button, Card, Pressable, Screen, Text, useToast } from "@/ui";
import { Bell, Car, ChevronRight, CreditCard, Gauge, Heart, LogOut, MapPin, MessageCircle, Palette, Phone, User, type LucideIcon } from "@/ui/icons";

const TESTS: { href: Href; icon: LucideIcon; title: string }[] = [
  { href: "/dev/design", icon: Palette, title: "Design system" },
  { href: "/dev/grid", icon: Gauge, title: "500 products" },
  { href: "/dev/payment", icon: CreditCard, title: "Razorpay test payment" },
  { href: "/dev/push", icon: Bell, title: "Notifications" },
];

export default function Account() {
  const router = useRouter();
  const toast = useToast();
  const me = useMe();
  const signOut = () => {
    // The server forgets this phone too; if it can't be reached, the token still leaves the phone.
    api("/auth/sign-out", { method: "POST" }).catch(() => {});
    useSession.getState().end();
    toast("Signed out. Your cart stays on this phone.");
  };
  const car = useShopper((s) => s.car);
  const saved = useShopper((s) => s.wishes.length);
  const support = useConfig().data?.support;
  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        Account
      </Text>
      {me ? (
        <Card style={styles.list}>
          <Row icon={User} title={me.name ?? "Signed in"} body={me.mobile ?? me.email ?? undefined} />
          <Row icon={MapPin} title="Addresses" onPress={() => router.push("/addresses")} line />
          <Row icon={LogOut} title="Sign out" onPress={signOut} line />
        </Card>
      ) : (
        <Button title="Sign in or create an account" full onPress={() => router.push("/sign-in")} />
      )}
      <Card style={styles.list}>
        <Row icon={Car} title="My car" body={car?.label ?? "Choose it to see what fits"} onPress={() => router.push("/car")} />
        <Row icon={Heart} title="Wishlist" body={saved === 0 ? "Nothing saved yet" : saved === 1 ? "1 product" : `${saved} products`} onPress={() => router.push("/wishlist")} line />
      </Card>
      {support && (
        <Card style={styles.list}>
          <Row icon={Phone} title="Call us" body={support.phone} onPress={() => Linking.openURL(`tel:${support.phone.replace(/\s/g, "")}`).catch(() => {})} />
          <Row icon={MessageCircle} title="Email us" body={support.email} onPress={() => Linking.openURL(`mailto:${support.email}`).catch(() => {})} line />
        </Card>
      )}
      {testScreensOn && (
        <View style={styles.tests}>
          <Text variant="smallStrong" color="dim">
            Test pages · {variant} version
          </Text>
          <Card style={styles.list}>
            {TESTS.map((t, i) => (
              <Row key={t.title} icon={t.icon} title={t.title} onPress={() => router.push(t.href)} line={i > 0} />
            ))}
          </Card>
        </View>
      )}
    </Screen>
  );
}

function Row({ icon: Icon, title, body, onPress, line = false }: { icon: LucideIcon; title: string; body?: string; onPress?: () => void; line?: boolean }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityLabel={body ? `${title}: ${body}` : title} style={[styles.row, line && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
      <Icon size={21} color={c.muted} />
      <View style={styles.words}>
        <Text variant="strong">{title}</Text>
        {body && (
          <Text variant="small" color="muted">
            {body}
          </Text>
        )}
      </View>
      {onPress && <ChevronRight size={18} color={c.dim} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { paddingVertical: 0, gap: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: space.lg, paddingVertical: space.lg },
  words: { flex: 1 },
  tests: { gap: space.sm },
});
