"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { api, ApiFailure } from "@/lib/vendor/client";

/** Marks a payment the order couldn't use as returned, with a note for the audit log. */
export function StrayDone({ id }: { id: string }) {
  const router = useRouter();
  const uid = useId();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || note.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/stray-payments/${encodeURIComponent(id)}`, { body: { note } });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiFailure ? (err.fields.note ?? err.message) : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="mt-3 flex flex-wrap items-end gap-2">
      <div className="min-w-0 flex-1 basis-56">
        <label className="label" htmlFor={uid}>Refund reference or note</label>
        <input id={uid} className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} autoComplete="off" />
      </div>
      <button type="submit" className="btn btn-outline btn-sm" disabled={busy || note.trim().length < 3}>{busy ? "Saving…" : "Mark as returned"}</button>
      {error && <p role="alert" className="basis-full text-xs text-danger">{error}</p>}
    </form>
  );
}
