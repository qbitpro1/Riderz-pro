"use client";

import { useId, useState } from "react";
import { fmtDay } from "@/lib/account/types";
import type { OwnPart, ownPartStatus } from "@/lib/orders/own-part";
import { api, ApiFailure } from "@/lib/vendor/client";

type Step = ReturnType<typeof ownPartStatus>;

/** What is known about the parcel, in one or two lines. */
export function OwnPartFacts({ own }: { own: OwnPart }) {
  const number = [own.courier, own.trackingNumber].filter(Boolean).join(" ");
  if (!own.shippedAt && !own.deliveredAt && !own.returnedAt) return null;
  return (
    <div className="mt-3 space-y-0.5 text-xs text-ash">
      {own.shippedAt && (
        <p>
          Shipped {fmtDay(own.shippedAt)}
          {number && ` · ${number}`}
          {own.trackingUrl && (
            <>
              {" · "}
              <a href={own.trackingUrl} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-accent underline underline-offset-4">Track parcel</a>
            </>
          )}
        </p>
      )}
      {own.deliveredAt && <p>Delivered {fmtDay(own.deliveredAt)}</p>}
      {own.returnedAt && <p>Returned {fmtDay(own.returnedAt)}: {own.returnReason}</p>}
    </div>
  );
}

/**
 * The next steps for what Riderzpro itself sends: shipped (with the courier, if any), delivered, returned.
 * Used by its seller panel and by Admin, each with its own address to post to.
 */
export function OwnPartActions({ url, step, own, onDone }: { url: string; step: Step; own: OwnPart; onDone: (answer: unknown) => void }) {
  const uid = useId();
  const [form, setForm] = useState<"ship" | "return" | null>(null);
  const [courier, setCourier] = useState(own.courier ?? "");
  const [number, setNumber] = useState(own.trackingNumber ?? "");
  const [link, setLink] = useState(own.trackingUrl ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function send(body: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const answer = await api(url, { body });
      setForm(null);
      onDone(answer);
    } catch (e) {
      setFields(e instanceof ApiFailure ? e.fields : {});
      setError(e instanceof ApiFailure ? e.message : "Couldn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const field = (id: string, label: string, value: string, set: (v: string) => void, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className="label" htmlFor={`${uid}-${id}`}>{label}</label>
      <input id={`${uid}-${id}`} className="field" value={value} onChange={(e) => set(e.target.value)} autoComplete="off" aria-invalid={Boolean(fields[id])} aria-describedby={fields[id] ? `${uid}-${id}-err` : undefined} {...more} />
      {fields[id] && <p id={`${uid}-${id}-err`} className="mt-1 text-xs text-danger">{fields[id]}</p>}
    </div>
  );

  const onWay = step === "accepted" || step === "shipped";
  if (!onWay && step !== "delivered") return null;
  return (
    <div className="mt-3">
      {form === "ship" ? (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send({ to: "shipped", courier, trackingNumber: number, trackingUrl: link });
          }}
        >
          {field("courier", "Courier (optional)", courier, setCourier, { maxLength: 60 })}
          {field("trackingNumber", "Tracking number (optional)", number, setNumber, { maxLength: 60 })}
          <div className="sm:col-span-2">{field("trackingUrl", "Tracking link (optional)", link, setLink, { type: "url", inputMode: "url", maxLength: 500, placeholder: "https://" })}</div>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Saving…" : step === "shipped" ? "Save details" : "Mark as shipped"}</button>
            <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setForm(null)}>Not now</button>
          </div>
        </form>
      ) : form === "return" ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send({ to: "returned", reason });
          }}
        >
          {field("reason", "Why it came back", reason, setReason, { maxLength: 300 })}
          <p className="text-xs text-ash">The stock goes back on sale. A refund is separate: Admin, Orders, Payment.</p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy || reason.trim().length < 3}>{busy ? "Saving…" : "Record the return"}</button>
            <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setForm(null)}>Not now</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {step === "accepted" && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => setForm("ship")}>Mark as shipped</button>}
          {onWay && <button type="button" className={`btn btn-sm ${step === "shipped" ? "btn-primary" : "btn-outline"}`} disabled={busy} onClick={() => void send({ to: "delivered" })}>Mark delivered</button>}
          {step === "shipped" && <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setForm("ship")}>Edit courier details</button>}
          {step === "delivered" && <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setForm("return")}>Record a return</button>}
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
    </div>
  );
}
