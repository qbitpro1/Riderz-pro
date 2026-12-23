"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BUSINESS_TYPES } from "@/lib/vendor/types";
import { api, ApiFailure } from "@/lib/vendor/client";

type Now = { email: string; mobile: string; fullName: string; businessType: string } | null;

/** The owner chooses Riderzpro's seller login here. The password is typed by them and shown to nobody. */
export function HouseLoginForm({ now, canChange }: { now: Now; canChange: boolean }) {
  const router = useRouter();
  const [v, setV] = useState({ email: now?.email ?? "", mobile: now?.mobile ?? "", fullName: now?.fullName ?? "", businessType: now?.businessType ?? "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      await api("/api/admin/house-store", { method: "PUT", body: v });
      setV({ ...v, password: "" });
      setMessage({ ok: true, text: now ? "Login changed. Every device signed in to the Riderzpro store is signed out." : "The Riderzpro store is ready. Sign in at /vendor/auth." });
      router.refresh();
    } catch (err) {
      if (err instanceof ApiFailure) setErrors(err.fields);
      setMessage({ ok: false, text: err instanceof ApiFailure ? err.message : "Couldn't save. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  const field = (k: "email" | "mobile" | "fullName" | "password", label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div>
      <label className="label" htmlFor={`house-${k}`}>{label}</label>
      <input id={`house-${k}`} className="field w-full" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} disabled={!canChange} aria-invalid={Boolean(errors[k])} {...props} />
      {errors[k] && <p className="mt-1 text-xs text-danger">{errors[k]}</p>}
    </div>
  );

  return (
    <form onSubmit={save} noValidate className="card mt-8 max-w-xl space-y-4 p-5">
      <p className="eyebrow">{now ? "Change the login" : "Choose the login"}</p>
      {field("fullName", "Who runs the store", { autoComplete: "name" })}
      {field("email", "Email for signing in", { type: "email", autoComplete: "off" })}
      {field("mobile", "Mobile number", { inputMode: "tel", autoComplete: "off" })}
      <div>
        <label className="label" htmlFor="house-type">Business type</label>
        <select id="house-type" className="field w-full" value={v.businessType} disabled={!canChange} onChange={(e) => setV({ ...v, businessType: e.target.value })}>
          <option value="">Choose</option>
          {BUSINESS_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        {errors.businessType && <p className="mt-1 text-xs text-danger">{errors.businessType}</p>}
      </div>
      {field("password", now ? "New password" : "Password", { type: "password", autoComplete: "new-password", placeholder: "10 or more characters, letters and numbers" })}
      {canChange ? (
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Saving…" : now ? "Change login" : "Create the Riderzpro store"}</button>
      ) : (
        <p className="text-xs text-dim">Only the owner can change this.</p>
      )}
      {message && <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-ash" : "text-danger"}`}>{message.text}</p>}
    </form>
  );
}
