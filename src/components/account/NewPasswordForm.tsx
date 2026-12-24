"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Notice, TextField, validate, type FieldErrors, focusFirstInvalid } from "@/components/vendor/auth/fields";
import { accountChecks, NO_CONNECTION } from "@/lib/client/checks";
import { useBrowserValue } from "@/lib/client/hooks";
import { SITE } from "@/lib/data/site";
import { ApiFailure, api } from "@/lib/vendor/client";
import { useAccount } from "./AccountContext";

/** The link's secret stands after "#", so it never reaches a server log (lib/server/password-links). */
export function NewPasswordForm() {
  const router = useRouter();
  const { refresh } = useAccount();
  const token = useBrowserValue(() => window.location.hash.slice(1), null);
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [fields, setFields] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const form = e.currentTarget;
    if (busy) return;
    setBusy(true);
    setError(null);
    const checks = await accountChecks.get();
    const checked = checks && validate(checks.linkPasswordSchema, { token, password });
    if (!checked?.ok) {
      setBusy(false);
      if (!checked) return setError(NO_CONNECTION);
      if (checked.fields.token) return setGone(true);
      setFields(checked.fields);
      focusFirstInvalid(form);
      return;
    }
    setFields({});
    try {
      await api("/api/account/password/link", { body: checked.data });
      await refresh();
      router.replace("/account");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiFailure && err.code === "link_gone") setGone(true);
      else setError(err instanceof ApiFailure ? err.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  if (gone || token === "") {
    return (
      <div className="space-y-3 text-sm text-ash">
        <p role="alert" className="font-semibold text-chalk">This link has expired or was already used.</p>
        <p>
          Call or WhatsApp us on <a href={SITE.phoneHref} className="text-accent underline underline-offset-2">{SITE.phone}</a> and we&apos;ll send you a new one.
        </p>
        <Link href="/account/sign-in" className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">
          Go to sign in
        </Link>
      </div>
    );
  }
  return (
    <form onSubmit={submit} onFocus={accountChecks.ready} noValidate className="space-y-4">
      {error && <Notice tone="error">{error}</Notice>}
      <div>
        <TextField
          id="new-password"
          label="New password"
          type={shown ? "text" : "password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          maxLength={128}
          error={fields.password}
          hint="8 or more characters, with a letter and a number."
        />
        <button type="button" className="mt-1 min-h-11 text-xs text-ash underline underline-offset-4 hover:text-chalk" onClick={() => setShown((v) => !v)} aria-pressed={shown}>
          {shown ? "Hide password" : "Show password"}
        </button>
      </div>
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? "Please wait…" : "Save and sign in"}
      </button>
    </form>
  );
}
