"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, MapPin, Package, ShieldCheck } from "lucide-react";
import { ApiFailure, api } from "@/lib/vendor/client";
import { accountChecks, NO_CONNECTION } from "@/lib/client/checks";
import { maskContact } from "@/lib/account/types";
import { Notice, TextField } from "@/components/vendor/auth/fields";
import { useAccount } from "./AccountContext";
import { DevLoginHint } from "@/components/ui/DevLoginHint";
import { PasswordSignIn } from "./PasswordSignIn";

const PERKS = [
  { icon: Package, title: "Your orders in one place", body: "See every order, what each seller has shipped and the courier tracking number." },
  { icon: MapPin, title: "Faster checkout", body: "Save your addresses once and pick one at checkout." },
  { icon: Heart, title: "Wishlist and car on every device", body: "Your saved products and the car you drive follow you when you sign in." },
  { icon: ShieldCheck, title: "Cash on delivery", body: "Signed-in customers can pay when the order arrives." },
];

const RESEND_AFTER = 30;
const message = (err: unknown) => (err instanceof ApiFailure ? err.message : "Something went wrong. Please try again.");

type Step = { kind: "ask" } | { kind: "code"; identifier: string; channel: "mobile" | "email"; target: string } | { kind: "name" };

/**
 * Sign-in by code: mobile or email → 6-digit code → signed in. A first sign-in creates the account and
 * asks for a name (it can be skipped). Where no code can be sent, a password form takes its place.
 */
export function SignInForm({
  next,
  google = false,
  codes,
  problem = null,
  startNew = false,
}: {
  next: string;
  /** Show "Continue with Google". */
  google?: boolean;
  /** Where a code can be sent right now. */
  codes: { mobile: boolean; email: boolean };
  problem?: string | null;
  /** Came from "Create an account". */
  startNew?: boolean;
}) {
  const anyCode = codes.mobile || codes.email;
  const [usePassword, setUsePassword] = useState(!anyCode);
  const router = useRouter();
  const { refresh } = useAccount();
  const [step, setStep] = useState<Step>({ kind: "ask" });
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(problem);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((n) => n - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  useEffect(() => {
    if (step.kind === "code") document.getElementById("code")?.focus();
  }, [step.kind]);

  async function finish() {
    await refresh();
    router.replace(next);
    router.refresh();
  }

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const raw = step.kind === "code" ? step.identifier : identifier;
    if (busy) return;
    setBusy(true);
    const checks = await accountChecks.get();
    setBusy(false);
    if (!checks) return setError(NO_CONNECTION);
    const parsed = checks.identifierSchema.safeParse(raw);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }
    if (!codes[parsed.data.channel]) {
      setFieldError(parsed.data.channel === "mobile" ? "We can't text codes yet. Use your email, or a password." : "We can't email codes yet. Use your mobile number, or a password.");
      return;
    }
    setBusy(true);
    setError(null);
    setFieldError(undefined);
    try {
      const res = await api<{ devCode?: string }>("/api/account/code/send", { body: { identifier: raw } });
      setStep({ kind: "code", identifier: raw, channel: parsed.data.channel, target: parsed.data.target });
      if (res.devCode) {
        setDevCode(res.devCode);
        setCode(res.devCode);
      } else {
        setCode("");
      }
      setWait(RESEND_AFTER);
    } catch (err) {
      if (err instanceof ApiFailure && err.fields.identifier) setFieldError(err.fields.identifier);
      else setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (step.kind !== "code" || busy) return;
    setBusy(true);
    const checks = await accountChecks.get();
    setBusy(false);
    if (!checks) return setError(NO_CONNECTION);
    const parsed = checks.codeSchema.safeParse(code);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }
    setBusy(true);
    setError(null);
    setFieldError(undefined);
    try {
      const res = await api<{ created: boolean }>("/api/account/code/verify", { body: { identifier: step.identifier, code: parsed.data } });
      if (res.created) {
        setStep({ kind: "name" });
        setBusy(false);
      } else {
        await finish();
      }
    } catch (err) {
      setFieldError(message(err));
      setCode("");
      setBusy(false);
    }
  }

  async function saveName(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const checks = await accountChecks.get();
    setBusy(false);
    if (!checks) return setError(NO_CONNECTION);
    const parsed = checks.profileSchema.safeParse({ name });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }
    setBusy(true);
    setFieldError(undefined);
    try {
      await api("/api/account/profile", { method: "PATCH", body: parsed.data });
      await finish();
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_minmax(0,28rem)] lg:gap-14">
      <aside className="order-2 lg:order-1 lg:pt-6">
        <p className="eyebrow mb-3">Your Riderzpro account</p>
        <h1 className="display-3 max-w-md">Orders, addresses and saved parts, in one place.</h1>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {PERKS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="card p-4">
              <Icon size={18} className="text-accent" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-chalk">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-ash">{body}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-xs text-dim">
          Selling on Riderzpro? <Link href="/vendor/auth" className="text-accent underline underline-offset-4">Online seller sign in</Link>
        </p>
      </aside>

      <section aria-label="Sign in" className="order-1 lg:order-2">
        <div className="card p-5 sm:p-7">
          {error && (
            <div className="mb-4">
              <Notice tone="error">{error}</Notice>
            </div>
          )}

          {step.kind === "ask" && usePassword && (
            <div className="space-y-4">
              {/* Above the long form: below it, a phone shows it only after scrolling. */}
              {google && <GoogleButton next={next} first />}
              <PasswordSignIn startNew={startNew} canCreate={!codes.mobile || !codes.email || process.env.NODE_ENV !== "production"} google={google} onSignedIn={finish} />
              {anyCode && (
                <button type="button" className="min-h-9 text-sm font-semibold text-accent" onClick={() => setUsePassword(false)}>
                  Get a code instead
                </button>
              )}
            </div>
          )}

          {step.kind === "ask" && !usePassword && (
            <form onSubmit={send} onFocus={accountChecks.ready} noValidate className="space-y-4">
              <DevLoginHint code />
              <div>
                <h2 className="font-display text-xl font-extrabold tracking-tight text-chalk">Sign in or create an account</h2>
                <p className="mt-1 text-sm text-ash">We&apos;ll send a 6-digit code. New here? The code creates your account.</p>
              </div>
              <TextField
                id="identifier"
                label={codes.mobile && codes.email ? "Mobile number or email" : codes.email ? "Email" : "Mobile number"}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoComplete="username"
                inputMode="email"
                placeholder={codes.mobile && codes.email ? "98765 43210 or you@example.com" : codes.email ? "you@example.com" : "98765 43210"}
                maxLength={254}
                error={fieldError}
                autoFocus
              />
              <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                {busy ? "Sending…" : "Send code"}
              </button>
              <button type="button" className="min-h-9 w-full text-sm text-ash underline underline-offset-4 hover:text-chalk" onClick={() => setUsePassword(true)}>
                Use a password instead
              </button>
              {google && <GoogleButton next={next} />}
              <p className="text-xs leading-relaxed text-dim">
                By continuing you agree to our <Link href="/legal/terms" className="underline underline-offset-2">terms</Link> and{" "}
                <Link href="/legal/privacy" className="underline underline-offset-2">privacy policy</Link>.
              </p>
            </form>
          )}

          {step.kind === "code" && (
            <form onSubmit={verify} noValidate className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-extrabold tracking-tight text-chalk">Enter your code</h2>
                <p className="mt-1 text-sm text-ash">
                  We sent a 6-digit code to {step.channel === "mobile" ? "+91 " : ""}
                  <span className="font-semibold text-chalk">{maskContact(step.target)}</span>. It expires in 10 minutes.
                </p>
                {devCode && (
                  <p className="mt-3 rounded border border-accent/40 bg-accent/10 p-2.5 text-xs text-accent">
                    <strong>Development OTP:</strong> <code className="font-mono font-bold tracking-wider">{devCode}</code> (auto-filled)
                  </p>
                )}
              </div>
              <TextField
                id="code"
                label="6-digit code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={6}
                className="[&_input]:tracking-[0.4em] [&_input]:tnum"
                error={fieldError}
              />
              <button type="submit" className="btn btn-primary btn-block" disabled={busy || code.length !== 6}>
                {busy ? "Checking…" : "Sign in"}
              </button>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <button
                  type="button"
                  className="text-ash underline underline-offset-4 hover:text-chalk"
                  onClick={() => {
                    setStep({ kind: "ask" });
                    setFieldError(undefined);
                    setError(null);
                  }}
                >
                  Use a different number or email
                </button>
                <button type="button" className="font-semibold text-accent disabled:text-dim" disabled={wait > 0 || busy} onClick={() => void send()}>
                  {wait > 0 ? `Resend in ${wait}s` : "Resend code"}
                </button>
              </div>
            </form>
          )}

          {step.kind === "name" && (
            <form onSubmit={saveName} noValidate className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-extrabold tracking-tight text-chalk">Welcome to Riderzpro</h2>
                <p className="mt-1 text-sm text-ash">Your account is ready. What should we call you?</p>
              </div>
              <TextField id="name" label="Your name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} error={fieldError} autoFocus />
              <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                {busy ? "Saving…" : "Continue"}
              </button>
              <button type="button" className="w-full text-sm text-ash underline underline-offset-4 hover:text-chalk" onClick={() => void finish()}>
                Skip for now
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}

function GoogleButton({ next, first = false }: { next: string; /** The other ways to sign in come after it, not before. */ first?: boolean }) {
  const or = (
    <div className="flex items-center gap-3 text-xs text-dim" aria-hidden="true">
      <span className="h-px flex-1 bg-tint/10" /> or <span className="h-px flex-1 bg-tint/10" />
    </div>
  );
  return (
    <div className="space-y-4">
      {!first && or}
      {/* A plain link: the server sends the browser to Google and back. */}
      <a href={`/api/auth/google?next=${encodeURIComponent(next)}`} className="btn btn-google btn-block">
        {/* Google's own "G", as in its branding guidelines: size and colours stay as they are. */}
        <svg width="20" height="20" viewBox="10 10 20 20" aria-hidden="true">
          <path fill="#4285F4" d="M29.6 20.2273C29.6 19.5182 29.5364 18.8364 29.4182 18.1818H20V22.05H25.3818C25.15 23.3 24.4455 24.3591 23.3864 25.0682V27.5773H26.6182C28.5091 25.8364 29.6 23.2727 29.6 20.2273Z" />
          <path fill="#34A853" d="M20 30C22.7 30 24.9636 29.1045 26.6181 27.5773L23.3863 25.0682C22.4909 25.6682 21.3454 26.0227 20 26.0227C17.3954 26.0227 15.1909 24.2636 14.4045 21.9H11.0636V24.4909C12.7091 27.7591 16.0909 30 20 30Z" />
          <path fill="#FBBC04" d="M14.4045 21.9C14.2045 21.3 14.0909 20.6591 14.0909 20C14.0909 19.3409 14.2045 18.7 14.4045 18.1V15.5091H11.0636C10.3864 16.8591 10 18.3864 10 20C10 21.6136 10.3864 23.1409 11.0636 24.4909L14.4045 21.9Z" />
          <path fill="#E94235" d="M20 13.9773C21.4681 13.9773 22.7863 14.4818 23.8227 15.4727L26.6909 12.6045C24.9591 10.9909 22.6954 10 20 10C16.0909 10 12.7091 12.2409 11.0636 15.5091L14.4045 18.1C15.1909 15.7364 17.3954 13.9773 20 13.9773Z" />
        </svg>
        Continue with Google
      </a>
      <p className="text-center text-xs text-dim">New here? This opens your account too.</p>
      {first && or}
    </div>
  );
}
