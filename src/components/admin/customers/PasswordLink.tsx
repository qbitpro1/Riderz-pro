"use client";

import { useState } from "react";
import { ApiFailure, api } from "@/lib/vendor/client";

/** Makes a one-use link for a customer who forgot their password. The link is shown once, here. */
export function PasswordLink({ customerId, mobile, email }: { customerId: string; mobile: string | null; email: string | null }) {
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ link: string; minutes: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function make() {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      setMade(await api<{ link: string; minutes: number }>(`/api/admin/customers/${customerId}/password-link`, { body: { checked: true } }));
      setChecked(false);
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card space-y-3 p-5 text-sm">
      <h2 className="eyebrow">Forgotten password</h2>
      {made ? (
        <div role="status" className="space-y-2">
          <p className="font-semibold text-chalk">Send this link to the customer. It works once, for {made.minutes} minutes, and is shown only now.</p>
          <p className="break-all rounded-sm bg-tint/5 p-2 font-mono text-xs text-ash">{made.link}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => navigator.clipboard.writeText(made.link).then(() => setCopied(true), () => setError("Copying didn't work. Select the link and copy it."))}
            >
              {copied ? "Copied" : "Copy link"}
            </button>
            {mobile && (
              <a className="btn btn-outline btn-sm" target="_blank" rel="noreferrer noopener" href={`https://wa.me/91${mobile}?text=${encodeURIComponent(`Riderzpro: choose a new password with this link. It works once, for ${made.minutes} minutes. ${made.link}`)}`}>
                WhatsApp to +91 {mobile}
              </a>
            )}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setMade(null)}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-xs leading-relaxed text-ash">
            {mobile ? `Ring +91 ${mobile} yourself` : `Write to ${email} yourself`}, even when the customer called you, and ask about a recent order or address. Send the link only there. It lets whoever has it into this account.
          </p>
          <label className="flex min-h-11 items-center gap-2 text-chalk">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
            I checked that this is the customer
          </label>
          <button type="button" className="btn btn-primary btn-sm" disabled={!checked || busy} onClick={make}>
            {busy ? "Making the link…" : "Make a password link"}
          </button>
        </>
      )}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
