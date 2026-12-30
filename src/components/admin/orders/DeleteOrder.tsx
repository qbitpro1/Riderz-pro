"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { rupees } from "@/lib/format";
import { api, ApiFailure } from "@/lib/vendor/client";

/** Deletes an order for good, after asking. `goTo`: where to go then, from the order's own page. */
export function DeleteOrder({ id, number, customer, total, paid, goTo }: { id: string; number: string; customer: string; total: number; /** Money came in online and hasn't all gone back. */ paid: boolean; goTo?: string }) {
  const router = useRouter();
  const uid = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/orders/${encodeURIComponent(id)}`, { method: "DELETE", body: { confirm: "DELETE" } });
      dialog.current?.close();
      if (goTo) router.replace(goTo);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiFailure ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-outline btn-sm border-danger/50 text-danger hover:border-danger" aria-label={`Delete order ${number}`} onClick={() => { setError(null); dialog.current?.showModal(); }}>
        Delete order
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`${uid}-t`}
        aria-describedby={`${uid}-d`}
        onCancel={(e) => { if (busy) e.preventDefault(); }}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] border border-tint/12 bg-carbon p-5 text-left text-sm normal-case text-chalk backdrop:bg-black/60 md:p-6"
      >
        <h2 id={`${uid}-t`} className="font-display text-lg font-extrabold leading-snug">Are you sure you want to delete this order?</h2>
        <div id={`${uid}-d`} className="mt-3 space-y-2 leading-relaxed text-ash">
          <p className="font-semibold text-chalk">{number} · {customer} · {rupees(total)}</p>
          <p>It is removed for good from the admin panel, the seller&apos;s panel and the customer&apos;s account. This can&apos;t be undone.</p>
          {paid && <p className="text-gold">The customer paid for this order online. Deleting it doesn&apos;t send the money back.</p>}
        </div>
        {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          {/* First, so Enter on the open window keeps the order. */}
          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => dialog.current?.close()}>Keep order</button>
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={remove}>{busy ? "Deleting…" : "Yes, delete"}</button>
        </div>
      </dialog>
    </>
  );
}
