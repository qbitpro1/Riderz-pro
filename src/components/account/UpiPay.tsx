"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { rupees } from "@/lib/format";
import { cleanReference, PROOF_MAX_MB, PROOF_TYPES, REFERENCE_RE, UPI_HOLD_HOURS, UPI_ID, UPI_PAYEE, upiQrHref, type UpiCustomerView } from "@/lib/payments/upi";
import { api, ApiFailure } from "@/lib/vendor/client";
import { useCart } from "@/components/cart/CartContext";
import { forgetAttempt, waitingUpi } from "@/components/cart/attempt";

/**
 * On the customer's order page while it is to be paid by UPI: our QR code, then the screenshot. The team
 * approves it (src/lib/server/upi.ts); nothing here says the order is paid before they do.
 */
export function UpiPay({ number, upi, phone }: { number: string; upi: UpiCustomerView; phone: string }) {
  const { take, synced } = useCart();
  const sent = upi.status === "submitted" || upi.status === "approved";
  // The screenshot is in: only now is what was ordered taken out of the cart.
  useEffect(() => {
    const w = synced && sent ? waitingUpi() : null;
    if (w?.number !== number) return;
    take(w.lines);
    forgetAttempt();
  }, [synced, sent, number, take]);

  if (upi.status === "approved") return null;
  if (upi.status === "submitted") {
    return (
      <section className="card border-gold/40 p-5" aria-labelledby="upi-h">
        <h2 id="upi-h" className="font-display text-lg font-extrabold text-chalk">We&apos;re checking your payment</h2>
        <p className="mt-2 text-sm text-ash">
          We have your screenshot for <span className="font-semibold text-chalk tnum">{rupees(upi.amount)}</span>. Once we see the money in our account, your order is
          confirmed and this page says so. Please don&apos;t pay again.
        </p>
        <p className="mt-2 text-xs text-dim">Questions? Call {phone} and give your order number, {number}.</p>
      </section>
    );
  }
  if (!upi.canSend) return null;
  return <PayAndSend number={number} upi={upi} phone={phone} />;
}

function PayAndSend({ number, upi, phone }: { number: string; upi: UpiCustomerView; phone: string }) {
  const router = useRouter();
  const uid = useId();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [errors, setErrors] = useState<{ file?: string; reference?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  function choose(f: File | null) {
    setErrors((e) => ({ ...e, file: undefined }));
    if (f && !PROOF_TYPES.includes(f.type)) return setErrors({ file: "Choose a picture: JPG, PNG or WebP." });
    if (f && f.size > PROOF_MAX_MB * 1024 * 1024) return setErrors({ file: `The picture must be under ${PROOF_MAX_MB} MB.` });
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : null);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(UPI_ID);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* the ID is on the page to be typed or selected */
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const ref = cleanReference(reference);
    const next = {
      ...(file ? {} : { file: "Choose the screenshot of your payment." }),
      ...(ref && !REFERENCE_RE.test(ref) ? { reference: "Usually 12 digits. Copy it from your UPI app, or leave it empty." } : {}),
    };
    setErrors(next);
    if (!file || next.reference) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("reference", reference);
      await api(`/api/account/orders/${encodeURIComponent(number)}/upi`, { form });
      router.refresh();
    } catch (err) {
      setBusy(false);
      if (!(err instanceof ApiFailure) || err.status >= 500) return setErrors({ form: "We couldn't send it just now. Your payment is safe: please press Send again." });
      // It arrived the first time, or the order moved on: show where it stands.
      if (err.status === 409) router.refresh();
      setErrors({ file: err.fields.file, reference: err.fields.reference, form: err.fields.file || err.fields.reference ? undefined : err.message });
    }
  }

  return (
    <section className="card border-accent/40 p-5" aria-labelledby="upi-h">
      <h2 id="upi-h" className="font-display text-lg font-extrabold text-chalk">
        {upi.orderCancelled ? "Already paid for this order?" : <>Pay <span className="tnum">{rupees(upi.amount)}</span> by UPI</>}
      </h2>
      {upi.status === "rejected" && (
        <p role="alert" className="mt-3 rounded-sm border border-danger/40 bg-danger/10 p-3 text-sm text-chalk">
          We couldn&apos;t accept your last screenshot: {upi.reason}
          <br />
          Already paid? Don&apos;t pay again. Send a clear screenshot, or call {phone}.
        </p>
      )}
      {upi.orderCancelled ? (
        <p className="mt-2 text-sm text-ash">
          This order was cancelled because we didn&apos;t get its payment in time. <span className="font-semibold text-chalk">Please don&apos;t pay for it now.</span> If you had already paid{" "}
          {rupees(upi.amount)}, send the screenshot here and we will return your money or help you order again.
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm text-ash">The order is confirmed after we have checked your payment.</p>
          <div className="mt-5 grid gap-5 sm:grid-cols-[13rem_1fr] sm:items-start">
            <div className="mx-auto w-52 sm:mx-0">
              {/* eslint-disable-next-line @next/next/no-img-element -- scanned by a camera: served exactly as it is */}
              <img src={upiQrHref(number)} alt={`UPI QR code to pay ${rupees(upi.amount)} to ${UPI_PAYEE}`} width={208} height={208} className="rounded-sm bg-white" />
              <a href={upiQrHref(number)} download={`riderzpro-${number}-upi.png`} className="mt-2 inline-flex min-h-11 w-full items-center justify-center text-xs font-semibold text-accent underline underline-offset-4">
                Save the QR code
              </a>
            </div>
            <ol className="list-decimal space-y-3 pl-5 text-sm text-ash marker:font-bold marker:text-chalk">
              <li>
                Scan this code with any UPI app (Google Pay, PhonePe, Paytm, BHIM). On this phone, save the code and choose it from your gallery in the UPI app, or pay to this UPI ID:
                <span className="mt-2 flex flex-wrap items-center gap-2">
                  <code className="select-all break-all rounded-sm bg-tint/8 px-2 py-1 text-chalk">{UPI_ID}</code>
                  <button type="button" onClick={() => void copy()} className="btn btn-outline btn-sm" aria-live="polite">{copied ? "Copied" : "Copy"}</button>
                </span>
              </li>
              <li>Check that the name shown is <span className="font-semibold text-chalk">{UPI_PAYEE}</span>.</li>
              <li>
                Check that the amount is exactly <span className="font-display text-base font-extrabold text-chalk tnum">{rupees(upi.amount)}</span>, and pay.
              </li>
              <li>Take a screenshot of the finished payment and send it below.</li>
            </ol>
          </div>
        </>
      )}

      <form onSubmit={send} noValidate className="mt-6 space-y-4 border-t border-tint/10 pt-5" aria-label="Send your payment screenshot">
        <div>
          <label className="label" htmlFor={`${uid}-f`}>Payment screenshot</label>
          <input
            id={`${uid}-f`}
            type="file"
            accept={PROOF_TYPES.join(",")}
            disabled={busy}
            onChange={(e) => choose(e.target.files?.[0] ?? null)}
            aria-invalid={Boolean(errors.file)}
            aria-describedby={`${uid}-fe`}
            className="block w-full text-sm text-ash file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-sm file:border-0 file:bg-tint/10 file:px-4 file:font-semibold file:text-chalk"
          />
          <p id={`${uid}-fe`} className={`mt-1 text-xs ${errors.file ? "text-danger" : "text-dim"}`}>{errors.file ?? "It must show the amount, the date and that the payment succeeded."}</p>
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element -- a picture still on this device
            <img src={preview} alt="Your screenshot" className="mt-3 max-h-64 w-auto rounded-sm border border-tint/10" />
          )}
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-r`}>UPI transaction ID (optional)</label>
          <input
            id={`${uid}-r`}
            className="field"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            disabled={busy}
            maxLength={60}
            autoComplete="off"
            placeholder="12-digit number, also called UTR"
            aria-invalid={Boolean(errors.reference)}
            aria-describedby={errors.reference ? `${uid}-re` : undefined}
          />
          {errors.reference && <p id={`${uid}-re`} className="mt-1 text-xs text-danger">{errors.reference}</p>}
        </div>
        {errors.form && <p role="alert" className="text-sm text-danger">{errors.form}</p>}
        <button type="submit" disabled={busy} aria-busy={busy} className="btn btn-primary btn-block">
          <Icon name="shield" size={16} />
          {busy ? "Sending…" : "Send payment screenshot"}
        </button>
        {!upi.orderCancelled && <p className="text-xs text-dim">If nothing is sent within {UPI_HOLD_HOURS} hours the order is cancelled. You can come back to this page from My orders.</p>}
      </form>
    </section>
  );
}
