"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { SelectField, TextField } from "@/components/vendor/auth/fields";
import { api, ApiFailure } from "@/lib/vendor/client";
import type { WarrantySettings } from "@/lib/warranty/types";

/** The warranty on covers and the thank-you coupon (PUT /api/admin/settings/warranty). */
export function WarrantySettingsForm({ saved, coupons, canChange }: { saved: WarrantySettings; coupons: { code: string; offer: string }[]; canChange: boolean }) {
  const router = useRouter();
  const uid = useId();
  const [months, setMonths] = useState(saved.coverMonths ? String(saved.coverMonths) : "");
  const [code, setCode] = useState(saved.couponCode ?? "");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  // A chosen coupon that has ended since stays visible, so it can be changed.
  const gone = saved.couponCode && !coupons.some((c) => c.code === saved.couponCode) ? saved.couponCode : null;

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      await api("/api/admin/settings/warranty", { method: "PUT", body: { coverMonths: months ? Number(months) : null, couponCode: code || null } });
      setMessage({ ok: true, text: "✓ Saved." });
      router.refresh();
    } catch (err) {
      if (err instanceof ApiFailure) setErrors(err.fields);
      setMessage({ ok: false, text: err instanceof ApiFailure ? err.message : "Couldn't save. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} noValidate className="card mt-3 max-w-2xl space-y-4 p-5" aria-label="Warranty and coupon">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id={`${uid}-m`} label="Warranty on covers (months)" inputMode="numeric" maxLength={2} disabled={!canChange} value={months} onChange={(e) => setMonths(e.target.value.replace(/\D/g, ""))} error={errors.coverMonths} hint="Empty: the page names no period. A change applies to covers registered after it." />
        <SelectField id={`${uid}-c`} label="Coupon for saying yes to offers" disabled={!canChange} value={code} onChange={(e) => setCode(e.target.value)} error={errors.couponCode} hint={gone && code === gone ? "This coupon isn't active, so nobody sees it." : "Shown after registering, only to people who agree to offers."}>
          <option value="">No coupon</option>
          {gone && <option value={gone}>{gone} (not active)</option>}
          {coupons.map((c) => <option key={c.code} value={c.code}>{c.code}: {c.offer}</option>)}
        </SelectField>
      </div>
      {canChange ? <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Saving…" : "Save"}</button> : <p className="text-xs text-ash">Only the owner can change this.</p>}
      {message && <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-chalk" : "text-danger"}`}>{message.text}</p>}
    </form>
  );
}
