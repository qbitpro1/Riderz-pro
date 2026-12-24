import type { Customer, SignedIn } from "@contract";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, ApiFailure } from "@/api/client";
import { useConfig } from "@/api/queries";
import { continueWithGoogle, googleOffered } from "@/features/account/google";
import { GoogleButton } from "@/features/account/GoogleButton";
import { identify, passwordProblem, type Identifier } from "@/features/account/identify";
import { haptic } from "@/lib/haptics";
import { useSession } from "@/stores/session";
import { space, useColors } from "@/theme";
import { Button, IconButton, Input, Pressable, Text } from "@/ui";
import { ArrowLeft, X } from "@/ui/icons";

type Step = "who" | "code" | "password" | "create" | "name";
const RESEND_S = 30;

const TITLE: Record<Step, string> = { who: "Sign in or create an account", code: "Enter the code", password: "Enter your password", create: "Create your account", name: "What's your name?" };

/** Over whatever the shopper was doing. The cart stays, and joins the account's by itself (features/account/sync). */
export default function SignIn() {
  const c = useColors();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const config = useConfig().data;
  const signIn = config?.signIn;
  const { begin, update } = useSession();

  const [step, setStep] = useState<Step>("who");
  const [text, setText] = useState("");
  const [id, setId] = useState<Identifier | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** The last thing tried was Google, so its button shows the spinner and its problem. */
  const [viaGoogle, setViaGoogle] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (err) {
      haptic.error();
      const f = err instanceof ApiFailure ? err : null;
      setError(f ? (Object.values(f.fields)[0] ?? f.message) : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  // Opened by a link, there is nothing to go back to.
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const finish = () => {
    haptic.success();
    // Only a page of the app: a link from outside can carry any `next`.
    if (next && /^\/(?!\/)/.test(next)) router.replace(next as Href);
    else close();
  };
  const enter = (s: SignedIn) => {
    begin(s);
    if (s.customer.name) finish();
    else {
      setError(null);
      setStep("name");
    }
  };

  const sendCode = async (to: Identifier) => {
    const r = await api<{ devCode?: string }>("/auth/code/send", { method: "POST", body: { identifier: to.value } });
    setHint(__DEV__ && r.devCode ? `Development: the code is ${r.devCode}` : null);
    setCode("");
    setWait(RESEND_S);
    setStep("code");
  };
  const start = () => {
    const who = identify(text);
    setViaGoogle(false);
    if (!who) return setError("Enter a 10-digit mobile number or an email");
    setId(who);
    void run(async () => {
      // Without a way to send a code to it, a password is the way in.
      if (signIn?.codes[who.channel]) await sendCode(who);
      else setStep("password");
    });
  };
  const googleId = googleOffered(signIn);
  const withGoogle = () => {
    if (!googleId || busy) return;
    setViaGoogle(true);
    void run(async () => {
      const s = await continueWithGoogle(googleId);
      if (s) enter(s); // otherwise they closed Google's screen: nothing to say
    });
  };
  const checkCode = (digits: string) =>
    run(async () => enter(await api<SignedIn>("/auth/code/verify", { method: "POST", body: { identifier: id!.value, code: digits } })));
  const withPassword = () => run(async () => enter(await api<SignedIn>("/auth/password/sign-in", { method: "POST", body: { identifier: id!.value, password } })));
  const create = () => {
    const wrong = name.trim().length < 2 ? "Enter your name" : passwordProblem(password);
    if (wrong) return setError(wrong);
    void run(async () => enter(await api<SignedIn>("/auth/password/sign-up", { method: "POST", body: { name: name.trim(), identifier: id!.value, password } })));
  };
  const saveName = () => {
    if (name.trim().length < 2) return setError("Enter your name");
    void run(async () => {
      update((await api<{ customer: Customer }>("/me", { method: "PATCH", body: { name: name.trim() } })).customer);
      finish();
    });
  };
  const go = (to: Step) => {
    setError(null);
    setPassword("");
    setStep(to);
  };

  const mobile = id?.channel === "mobile";
  const canCreate = id !== null && signIn?.passwordSignUp[id.channel] === true;
  const codes = id !== null && signIn?.codes[id.channel] === true;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={[styles.page, { backgroundColor: c.bg }]}>
      <View style={styles.head}>
        {step === "who" || step === "name" ? <IconButton icon={X} label="Close" onPress={step === "name" ? finish : close} /> : <IconButton icon={ArrowLeft} label="Back" onPress={() => go("who")} />}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingBottom: bottom + space.xl }]}>
        <Text variant="title" accessibilityRole="header">
          {TITLE[step]}
        </Text>

        {step === "who" && (
          <>
            <Text color="muted">Your cart is kept. An account lets you order, track it and see your bills.</Text>
            <Input label="Mobile number or email" value={text} onChangeText={setText} error={viaGoogle ? null : error} autoFocus autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" keyboardType="email-address" returnKeyType="go" onSubmitEditing={start} />
            <Button title="Continue" onPress={start} busy={busy && !viaGoogle} disabled={busy} full />
            {googleId && <GoogleButton onPress={withGoogle} busy={busy && viaGoogle} disabled={busy} error={viaGoogle ? error : null} />}
          </>
        )}

        {step === "code" && (
          <>
            <Text color="muted">
              Sent to {mobile ? `+91 ${id!.value}` : id!.value}.
            </Text>
            <Input
              label="6-digit code"
              value={code}
              onChangeText={(v) => {
                const digits = v.replace(/\D/g, "").slice(0, 6);
                setCode(digits);
                // The last digit is enough: no button to look for.
                if (digits.length === 6) void checkCode(digits);
              }}
              error={error}
              hint={hint ?? undefined}
              autoFocus
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete={mobile ? "sms-otp" : "one-time-code"}
            />
            <Button title="Continue" onPress={() => void checkCode(code)} busy={busy} disabled={code.length < 6} full />
            <Link label={wait > 0 ? `Send again in ${wait} s` : "Send the code again"} off={wait > 0 || busy} onPress={() => void run(() => sendCode(id!))} />
            <Link label="Use my password instead" onPress={() => go("password")} />
          </>
        )}

        {step === "password" && (
          <>
            <Text color="muted">For {id!.value}.</Text>
            <Input label="Password" value={password} onChangeText={setPassword} error={error} autoFocus secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => void withPassword()} />
            <Button title="Sign in" onPress={() => void withPassword()} busy={busy} disabled={!password} full />
            {canCreate && <Link label="New here? Create an account" onPress={() => go("create")} />}
            {codes ? (
              <Link label="Send me a code instead" onPress={() => void run(() => sendCode(id!))} />
            ) : (
              config && <Text color="muted">Forgot your password? Call or WhatsApp us on {config.support.phone}. We check that it is you and send you a link to choose a new one.</Text>
            )}
          </>
        )}

        {step === "create" && (
          <>
            <Text color="muted">For {id!.value}.</Text>
            <Input label="Your name" value={name} onChangeText={setName} autoFocus autoComplete="name" textContentType="name" />
            <Input label="Password" value={password} onChangeText={setPassword} error={error} hint="8 or more characters, with letters and numbers" secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" returnKeyType="go" onSubmitEditing={create} />
            <Button title="Create account" onPress={create} busy={busy} full />
            <Link label="I already have an account" onPress={() => go("password")} />
          </>
        )}

        {step === "name" && (
          <>
            <Text color="muted">So the courier knows who the parcel is for.</Text>
            <Input label="Your name" value={name} onChangeText={setName} error={error} autoFocus autoComplete="name" textContentType="name" returnKeyType="go" onSubmitEditing={saveName} />
            <Button title="Continue" onPress={saveName} busy={busy} full />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Link({ label, onPress, off = false }: { label: string; onPress: () => void; off?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={off} hitSlop={10} accessibilityLabel={label} style={styles.link}>
      <Text variant="smallStrong" color={off ? "dim" : "accent"}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  head: { paddingTop: space.lg, paddingHorizontal: space.sm },
  body: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.lg },
  link: { alignSelf: "center", minHeight: 32, justifyContent: "center" },
});
