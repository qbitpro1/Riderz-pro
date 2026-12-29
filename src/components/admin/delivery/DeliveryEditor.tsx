"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { deliverySentence, readDelivery, type DeliveryRule } from "@/lib/store/shipping";
import { api, ApiFailure } from "@/lib/vendor/client";

const digits = (v: string) => v.replace(/[^0-9]/g, "");

/** From which amount delivery is free, and the charge below it (PUT /api/admin/settings/delivery). */
export function DeliveryEditor({ saved, canChange }: { saved: DeliveryRule; canChange: boolean }) {
  const router = useRouter();
  const uid = useId();
  const [freeOver, setFreeOver] = useState(String(saved.freeOver));
  const [fee, setFee] = useState(String(saved.fee));
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const always = freeOver !== "" && Number(freeOver) === 0;
  // With delivery free on every order the charge isn't used: the last one is kept for later.
  const next = { freeOver: Number(freeOver), fee: always && fee === "" ? saved.fee : Number(fee) };
  const read = readDelivery(next);
  const valid = freeOver !== "" && read.freeOver === next.freeOver && read.fee === next.fee;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    // An empty box is not 0: nobody makes delivery free by clearing it.
    const missing: Record<string, string> = {};
    if (freeOver === "") missing.freeOver = "Enter an amount. 0 makes delivery free on every order";
    if (fee === "" && !always) missing.fee = "Enter the charge below that amount";
    setErrors(missing);
    if (Object.keys(missing).length > 0) return;
    setBusy(true);
    try {
      await api("/api/admin/settings/delivery", { method: "PUT", body: next });
      setFee(String(next.fee));
      setMessage({ ok: true, text: `✓ Saved. ${deliverySentence(next)}` });
      router.refresh();
    } catch (err) {
      if (err instanceof ApiFailure) setErrors(err.fields);
      setMessage({ ok: false, text: err instanceof ApiFailure ? err.message : "Couldn't save. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  const box = (k: "freeOver" | "fee", label: string, hint: string, value: string, set: (v: string) => void, disabled = false) => (
    <div>
      <label className="label" htmlFor={`${uid}-${k}`}>{label}</label>
      <input
        id={`${uid}-${k}`}
        className="field disabled:opacity-50"
        inputMode="numeric"
        maxLength={7}
        value={value}
        disabled={!canChange || disabled}
        aria-invalid={Boolean(errors[k])}
        aria-describedby={`${uid}-${k}-hint`}
        onChange={(e) => {
          set(digits(e.target.value));
          setErrors({});
          setMessage(null);
        }}
      />
      <p id={`${uid}-${k}-hint`} className={`mt-1 text-xs ${errors[k] ? "text-danger" : "text-dim"}`}>{errors[k] ?? hint}</p>
    </div>
  );

  return (
    <form onSubmit={save} noValidate className="card mt-8 max-w-2xl space-y-4 p-5" aria-label="Delivery charge">
      <div className="grid gap-4 sm:grid-cols-2">
        {box("freeOver", "Free delivery from (₹)", "The least a customer must buy. Put 0 for free delivery on every order.", freeOver, setFreeOver)}
        {box("fee", "Charge below that (₹)", always ? "Not used while delivery is free on every order." : "Added to smaller orders.", fee, setFee, always)}
      </div>
      {valid && <p className="rounded-sm border border-tint/10 px-4 py-3 text-sm text-chalk">Customers will see: {deliverySentence(next)}</p>}
      {canChange ? (
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      ) : (
        <p className="text-xs text-ash">Only the owner can change this.</p>
      )}
      {message && <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-chalk" : "text-danger"}`}>{message.text}</p>}
      <p className="border-t border-tint/10 pt-4 text-xs text-ash">
        Google Shopping keeps its own copy. After a change, open Google Merchant Center → Shipping and returns and enter the same amounts, or Google may stop showing products.
      </p>
    </form>
  );
}
