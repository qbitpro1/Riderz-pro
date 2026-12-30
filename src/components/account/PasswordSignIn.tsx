"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ApiFailure, api } from "@/lib/vendor/client";
import { accountChecks, NO_CONNECTION } from "@/lib/client/checks";
import { Notice, TextField, validate, type FieldErrors, focusFirstInvalid } from "@/components/vendor/auth/fields";
import { SITE } from "@/lib/data/site";

/**
 * Sign in, or open an account, with a mobile number or email and a password. Shown when no code can
 * be sent (no email or SMS provider), and as "Use a password instead" when codes work.
 */
export function PasswordSignIn({ canCreate, startNew = false, google = false, onSignedIn }: { /** Open on "Create account". */ startNew?: boolean; /** Accounts can be opened with a password here. */ canCreate: boolean; /** "Continue with Google" stands above. */ google?: boolean; onSignedIn: () => Promise<void> }) {
  const [create, setCreate] = useState(canCreate && startNew);
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [fields, setFields] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = create ? { name, identifier, password } : { identifier, password };
    if (busy) return;
    setBusy(true);
    const checks = await accountChecks.get();
    setBusy(false);
    if (!checks) return setError(NO_CONNECTION);
    const checked = validate(create ? checks.passwordSignUpSchema : checks.passwordSignInSchema, body);
    setError(null);
    if (!checked.ok) {
      setFields(checked.fields);
      focusFirstInvalid(form);
      return;
    }
    setFields({});
    setBusy(true);
    try {
      await api(`/api/account/password/${create ? "sign-up" : "sign-in"}`, { body });
      await onSignedIn();
    } catch (err) {
      if (err instanceof ApiFailure && Object.keys(err.fields).length) setFields(err.fields);
      else setError(err instanceof ApiFailure ? err.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  const tab = (on: boolean) =>
    `min-h-11 flex-1 border-b-2 text-sm font-semibold ${on ? "border-accent text-chalk" : "border-tint/10 text-ash hover:text-chalk"}`;

  return (
    <form onSubmit={submit} onFocus={accountChecks.ready} noValidate className="space-y-4">
      {canCreate ? (
        <div className="flex" role="group" aria-label="Sign in or create an account">
          <button type="button" className={tab(!create)} aria-pressed={!create} onClick={() => { setCreate(false); setFields({}); setError(null); }}>
            Sign in
          </button>
          <button type="button" className={tab(create)} aria-pressed={create} onClick={() => { setCreate(true); setFields({}); setError(null); }}>
            Create account
          </button>
        </div>
      ) : (
        <h2 className="font-display text-xl font-extrabold tracking-tight text-chalk">Sign in with your password</h2>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {create && <TextField id="signup-name" label="Your name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} error={fields.name} />}
      <TextField
        id="identifier"
        label="Mobile number or email"
        value={identifier}
        onChange={(e) => setIdentifier(e.target.value)}
        autoComplete="username"
        inputMode="email"
        placeholder="98765 43210 or you@example.com"
        maxLength={254}
        error={fields.identifier}
        hint={create ? "We use it to reach you about your orders." : undefined}
      />
      <div>
        <TextField
          id="password"
          label="Password"
          type={shown ? "text" : "password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={create ? "new-password" : "current-password"}
          maxLength={128}
          error={fields.password}
          hint={create ? "8 or more characters, with a letter and a number." : undefined}
        />
        <button type="button" className="mt-1 min-h-9 text-xs text-ash underline underline-offset-4 hover:text-chalk" onClick={() => setShown((v) => !v)} aria-pressed={shown}>
          {shown ? "Hide password" : "Show password"}
        </button>
      </div>
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? "Please wait…" : create ? "Create account" : "Sign in"}
      </button>
      {!create && (
        <p className="text-xs leading-relaxed text-dim">
          Forgot your password? {canCreate ? <>Call or WhatsApp us on <a href={SITE.phoneHref} className="underline underline-offset-2">{SITE.phone}</a>. We check that it is you and send you a link to choose a new one.</> : "Sign in with a code, then set a new one in Settings."}
          {google && " If you have used Google here before, continue with Google above."}
        </p>
      )}
      <p className="text-xs leading-relaxed text-dim">
        By continuing you agree to our <Link href="/legal/terms" className="underline underline-offset-2">terms</Link> and{" "}
        <Link href="/legal/privacy" className="underline underline-offset-2">privacy policy</Link>.
      </p>
    </form>
  );
}
