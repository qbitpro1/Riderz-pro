"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AdminRegistration } from "@/lib/server/warranty";
import { api, ApiFailure } from "@/lib/vendor/client";
import { dayText, productLabel, shopLabel } from "@/lib/warranty/types";

const OFFERS = { yes: { word: "Yes to offers", className: "text-cl-fit" }, no: { word: "No offers", className: "text-dim" }, stopped: { word: "Offers stopped", className: "text-gold" } };

/** One registered product, with what the team may do for its owner. */
export function RegistrationCard({ r }: { r: AdminRegistration }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function act(action: "stop_offers" | "remove") {
    if (action === "remove" && !window.confirm(`Delete ${r.number}? Do this only if the customer asked. It can't be undone.`)) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/warranty/${r.id}`, { body: { action } });
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="card p-4 text-sm">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-semibold text-chalk">{r.name}</span>
        <a href={`tel:+91${r.phone}`} className="text-accent underline underline-offset-4">{r.phone}</a>
        <span className={`text-xs font-semibold ${OFFERS[r.offers].className}`}>{OFFERS[r.offers].word}</span>
        <span className="ml-auto text-xs text-dim">{r.number}</span>
      </div>
      <p className="mt-2">{r.productName ?? productLabel(r.product)} · {r.vehicle}</p>
      <p className="mt-1 text-xs text-ash">
        Bought {dayText(r.boughtOn)}, {shopLabel(r.boughtFrom)}{r.orderRef ? ` (${r.orderRef})` : ""}.{" "}
        {r.until ? `Warranty until ${dayText(r.until)}.` : r.product === "other" ? "Warranty as sold with the product." : "Registered before a warranty period was set."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {r.offers === "yes" && <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => act("stop_offers")}>Stop offers</button>}
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => act("remove")}>Delete</button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
    </article>
  );
}
