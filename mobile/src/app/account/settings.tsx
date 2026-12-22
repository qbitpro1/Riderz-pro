import type { Customer, SignedIn } from "@contract";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Linking, Platform, StyleSheet, Switch, View } from "react-native";
import { api, ApiFailure } from "@/api/client";
import { queryClient } from "@/api/queries";
import { identify, passwordProblem, type Identifier } from "@/features/account/identify";
import { turnOff, turnOn, useUpdates } from "@/features/account/notifications";
import { haptic } from "@/lib/haptics";
import { useCheckout } from "@/stores/checkout";
import { useMe, useSession } from "@/stores/session";
import { space, useColors } from "@/theme";
import { Button, Card, EmptyState, Input, Screen, Text, useToast } from "@/ui";
import { User } from "@/ui/icons";

/** Name, contacts, password, order updates, signing out everywhere, and deleting the account. */
export default function Settings() {
  const router = useRouter();
  const me = useMe();
  if (!me) return <EmptyState icon={User} title="You're signed out" action="Sign in" onAction={() => router.push("/sign-in")} />;
  return (
    <Screen header>
      <Name me={me} />
      <Contact me={me} channel="mobile" />
      <Contact me={me} channel="email" />
      <Password me={me} />
      <Updates />
      <Leave />
    </Screen>
  );
}

/** One job at a time, its error in words. */
function useJob() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (err) {
      haptic.error();
      setError(err instanceof ApiFailure ? (Object.values(err.fields)[0] ?? err.message) : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

function Name({ me }: { me: Customer }) {
  const toast = useToast();
  const { busy, error, setError, run } = useJob();
  const [name, setName] = useState(me.name ?? "");
  const save = () => {
    if (name.trim().length < 2) return setError("Enter your name");
    void run(async () => {
      useSession.getState().update((await api<{ customer: Customer }>("/me", { method: "PATCH", body: { name: name.trim() } })).customer);
      toast("Saved");
    });
  };
  return (
    <Card>
      <Input label="Your name" value={name} onChangeText={setName} error={error} autoComplete="name" />
      {name.trim() !== (me.name ?? "") && <Button title="Save" onPress={save} busy={busy} />}
    </Card>
  );
}

function Contact({ me, channel }: { me: Customer; channel: Identifier["channel"] }) {
  const toast = useToast();
  const { busy, error, setError, run } = useJob();
  const now = me[channel];
  const proved = channel === "mobile" ? me.mobileVerified : me.emailVerified;
  const what = channel === "mobile" ? "Mobile number" : "Email";
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [hint, setHint] = useState<string | null>(null);

  const send = () => {
    const id = identify(value);
    if (id?.channel !== channel) return setError(channel === "mobile" ? "Enter a 10-digit mobile number" : "Enter a valid email");
    void run(async () => {
      const r = await api<{ devCode?: string }>("/me/contact/send", { method: "POST", body: { identifier: id.value } });
      setHint(__DEV__ && r.devCode ? `Development: the code is ${r.devCode}` : null);
      setSentTo(id.value);
    });
  };
  const check = () =>
    run(async () => {
      useSession.getState().update((await api<{ customer: Customer }>("/me/contact/verify", { method: "POST", body: { identifier: sentTo, code } })).customer);
      setOpen(false);
      setSentTo(null);
      setCode("");
      toast(`${what} saved`);
    });

  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.grow}>
          <Text variant="smallStrong" color="muted">
            {what}
          </Text>
          <Text>{now ?? "Not added"}</Text>
          {now && !proved && (
            <Text variant="small" color="gold">
              Not confirmed yet
            </Text>
          )}
        </View>
        {!open && (
          <Button
            title={!now ? "Add" : proved ? "Change" : "Confirm"}
            kind="outline"
            onPress={() => {
              setValue(now && !proved ? now : "");
              setOpen(true);
            }}
          />
        )}
      </View>
      {open && !sentTo && (
        <>
          <Input label={`New ${what.toLowerCase()}`} value={value} onChangeText={setValue} error={error} autoFocus autoCapitalize="none" keyboardType={channel === "mobile" ? "phone-pad" : "email-address"} />
          <Button title="Send a code" onPress={send} busy={busy} full />
        </>
      )}
      {open && sentTo && (
        <>
          <Input label={`Code sent to ${sentTo}`} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))} error={error} hint={hint ?? undefined} autoFocus keyboardType="number-pad" textContentType="oneTimeCode" autoComplete={channel === "mobile" ? "sms-otp" : "one-time-code"} />
          <Button title="Confirm" onPress={() => void check()} busy={busy} disabled={code.length < 6} full />
        </>
      )}
    </Card>
  );
}

function Password({ me }: { me: Customer }) {
  const toast = useToast();
  const { busy, error, setError, run } = useJob();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const save = () => {
    const wrong = passwordProblem(next);
    if (wrong) return setError(wrong);
    void run(async () => {
      const s = await api<SignedIn>("/me/password", { method: "PUT", body: { ...(me.hasPassword ? { current } : {}), next } });
      // A new sign-in for this phone; its cart was joined long ago.
      useSession.getState().begin(s);
      setOpen(false);
      setCurrent("");
      setNext("");
      toast("Password saved. Your other devices are signed out.");
    });
  };
  if (!open) return <Button title={me.hasPassword ? "Change password" : "Add a password"} kind="outline" full onPress={() => setOpen(true)} />;
  return (
    <Card>
      {me.hasPassword && <Input label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" />}
      <Input label="New password" value={next} onChangeText={setNext} error={error} hint="8 or more characters, with letters and numbers" secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" />
      <Button title="Save password" onPress={save} busy={busy} full />
    </Card>
  );
}

function Updates() {
  const c = useColors();
  const toast = useToast();
  const on = useUpdates((s) => s.on);
  const [busy, setBusy] = useState(false);
  const flip = async (to: boolean) => {
    setBusy(true);
    if (!to) await turnOff();
    else {
      const r = await turnOn();
      if (r === "blocked") toast("Notifications are off for Riderzpro in your phone's settings.", { label: "Settings", onPress: () => void Linking.openSettings() });
      else if (r === "failed" || r === "unsupported") toast("Order updates can't be switched on in this version of the app yet.");
    }
    setBusy(false);
  };
  return (
    <Card style={styles.row}>
      <View style={styles.grow}>
        <Text variant="strong">Order updates</Text>
        <Text variant="small" color="muted">
          Confirmed, shipped, rider arriving, delivered and refunds. Nothing else.
        </Text>
      </View>
      <Switch value={on} disabled={busy} onValueChange={(v) => void flip(v)} accessibilityLabel="Order updates" trackColor={{ true: c.good, false: c.raised }} thumbColor={Platform.OS === "android" ? c.text : undefined} />
    </Card>
  );
}

function Leave() {
  const router = useRouter();
  const toast = useToast();
  const { busy, error, setError, run } = useJob();
  const [deleting, setDeleting] = useState(false);
  const [word, setWord] = useState("");
  const forget = () => {
    useSession.getState().end();
    useCheckout.getState().setAttempt(null);
    for (const k of ["addresses", "orders", "tickets", "tracking", "invoice"]) queryClient.removeQueries({ queryKey: [k] });
  };
  return (
    <>
      <Button
        title="Sign out on every device"
        kind="outline"
        full
        busy={busy && !deleting}
        onPress={() =>
          void run(async () => {
            await api("/auth/sign-out?everywhere=1", { method: "POST" });
            forget();
            toast("Signed out everywhere");
            router.back();
          })
        }
      />
      {!deleting ? (
        <Button title="Delete my account" kind="ghost" full onPress={() => setDeleting(true)} />
      ) : (
        <Card>
          <Text variant="heading" color="danger">
            Delete your account?
          </Text>
          <Text color="muted">Your profile, addresses, car and wishlist are deleted for good. Records of past orders are kept, because tax law asks for them, but they are no longer linked to an account.</Text>
          <Input label="Type DELETE to confirm" value={word} onChangeText={setWord} error={error} autoCapitalize="characters" autoCorrect={false} />
          <Button
            title="Delete my account for good"
            kind="accent"
            full
            busy={busy}
            onPress={() => {
              if (word.trim().toUpperCase() !== "DELETE") return setError("Type DELETE to confirm");
              void run(async () => {
                await api("/me", { method: "DELETE", body: { confirm: "DELETE" } });
                forget();
                toast("Your account is deleted");
                router.back();
              });
            }}
          />
          <Button title="Keep my account" kind="outline" full onPress={() => setDeleting(false)} />
        </Card>
      )}
    </>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: "row", alignItems: "center", gap: space.md }, grow: { flex: 1 } });
