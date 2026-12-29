"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import Link from "next/link";
import { fmtDateTime } from "@/components/vendor/orders/format";
import { rupees } from "@/lib/format";
import { UPI_PAYEE, type UpiAdminView, type UpiProofView } from "@/lib/payments/upi";
import { api, ApiFailure } from "@/lib/vendor/client";

/** The UPI screenshots of an order, and the buttons that decide the one that waits. */
export function UpiReview({ orderId, upi, cancelled, canDecide }: { orderId: string; upi: UpiAdminView; cancelled: boolean; canDecide: boolean }) {
  const open = upi.proofs.find((p) => p.decision === null);
  const done = upi.proofs.filter((p) => p.decision !== null);
  return (
    <div className="mb-4 border-b border-tint/8 pb-4">
      {open ? (
        <OpenProof key={open.id} orderId={orderId} proof={open} amount={upi.amount} cancelled={cancelled} canDecide={canDecide} />
      ) : upi.status !== "approved" ? (
        <p className="text-sm text-ash">
          To be paid by UPI: <span className="font-bold text-chalk tnum">{rupees(upi.amount)}</span>. The customer hasn&apos;t sent {upi.status === "rejected" ? "another" : "a"} screenshot yet.
          {!cancelled && <> Without one the order is cancelled after {fmtDateTime(upi.holdUntil)}.</>}
        </p>
      ) : null}
      {done.length > 0 && (
        <ul className={`space-y-3 ${open || upi.status !== "approved" ? "mt-4 border-t border-tint/8 pt-4" : ""}`}>
          {done.map((p) => (
            <li key={p.id} className="flex items-start gap-3 text-xs text-ash">
              <Shot proof={p} small />
              <p className="min-w-0">
                <span className={`font-bold ${p.decision === "approved" ? "text-accent" : "text-danger"}`}>{p.decision === "approved" ? "Approved" : "Turned down"}</span>
                {p.decidedAt && <> {fmtDateTime(p.decidedAt)}</>} by {p.decidedBy}
                {p.reference && <><br />Transaction ID <span className="break-all text-chalk">{p.reference}</span></>}
                {p.reason && <><br />Reason: {p.reason}</>}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Shot({ proof, small = false }: { proof: UpiProofView; small?: boolean }) {
  return (
    <a href={proof.imageUrl} target="_blank" rel="noopener noreferrer" className={small ? "shrink-0" : "block"} aria-label="Open the payment screenshot in a new tab">
      {/* Private, behind the login: the image optimiser can't fetch it. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={proof.imageUrl} alt="Payment screenshot" loading={small ? "lazy" : "eager"} className={`rounded-sm border border-tint/15 bg-steel object-contain ${small ? "h-20 w-14" : "max-h-[28rem] min-h-40 w-full"}`} />
    </a>
  );
}

function OpenProof({ orderId, proof, amount, cancelled, canDecide }: { orderId: string; proof: UpiProofView; amount: number; cancelled: boolean; canDecide: boolean }) {
  const router = useRouter();
  const uid = useId();
  const [seen, setSeen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(body: { approve: true } | { approve: false; reason: string }) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/orders/${encodeURIComponent(orderId)}/upi`, { body: { proofId: proof.id, ...body } });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiFailure ? err.fields.reason ?? err.message : "Something went wrong. Please try again.");
      setBusy(false);
      if (err instanceof ApiFailure && err.status === 409) router.refresh();
    }
  }

  return (
    <div>
      <p className="mb-3 text-sm font-bold text-gold">Check this UPI payment</p>
      <Shot proof={proof} />
      <dl className="mt-3 space-y-1.5 text-sm">
        <div className="flex justify-between gap-4"><dt className="text-ash">Must be exactly</dt><dd className="font-display text-lg font-extrabold tnum">{rupees(amount)}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-ash">Transaction ID</dt><dd className="break-all text-right tnum">{proof.reference ?? "Not given"}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-ash">Sent</dt><dd className="text-right">{fmtDateTime(proof.submittedAt)}</dd></div>
      </dl>
      {proof.alsoOn.length > 0 && (
        <p role="alert" className="mt-3 rounded-sm border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
          Careful: {proof.alsoOn.map((a, n) => (
            <span key={`${a.orderId}-${a.what}`}>{n > 0 ? "; " : ""}the same {a.what === "picture" ? "picture" : "transaction ID"} was sent for order <Link href={`/admin/orders/${a.orderId}`} className="font-bold underline">{a.number}</Link></span>
          ))}. One payment can&apos;t pay for two orders.
        </p>
      )}
      {cancelled && <p className="mt-3 rounded-sm border border-gold/40 p-3 text-xs text-gold">This order is cancelled. If the money did arrive, approve it: the order stays cancelled and the amount appears under Refunds, to be sent back.</p>}
      {!canDecide ? (
        <p className="mt-3 text-xs text-dim">Your role can look at this but not approve it.</p>
      ) : rejecting ? (
        <div className="mt-4 space-y-2">
          <label className="label" htmlFor={`${uid}-r`}>What is wrong? The customer reads this.</label>
          <input id={`${uid}-r`} className="field" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} autoComplete="off" placeholder="The amount is ₹100 short" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary btn-sm disabled:cursor-not-allowed disabled:opacity-40" disabled={busy || reason.trim().length < 3} onClick={() => void decide({ approve: false, reason })}>{busy ? "Saving…" : "Turn it down"}</button>
            <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setRejecting(false)}>Back</button>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <label className="flex cursor-pointer items-start gap-3 text-sm text-chalk">
            <input type="checkbox" checked={seen} onChange={(e) => setSeen(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
            <span>I can see {rupees(amount)} in the {UPI_PAYEE} account. A screenshot alone can be faked.</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary btn-sm disabled:cursor-not-allowed disabled:opacity-40" disabled={busy || !seen} onClick={() => void decide({ approve: true })}>{busy ? "Saving…" : "Approve payment"}</button>
            <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setRejecting(true)}>Turn it down</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
    </div>
  );
}
