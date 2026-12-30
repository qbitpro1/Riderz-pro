"use client";

import Link from "next/link";
import { useState } from "react";
import { FileText } from "lucide-react";
import { rupees } from "@/lib/format";
import { api, ApiFailure } from "@/lib/vendor/client";
import { OwnPartActions, OwnPartFacts } from "@/components/orders/OwnPartActions";
import { askReviewOnWhatsApp } from "@/lib/orders/review-link";
import { UpiProof } from "@/components/vendor/orders/UpiProof";
import type { HouseOrder } from "@/lib/server/house-store";

const LABEL: Record<HouseOrder["step"], string> = { new: "New", accepted: "To ship", shipped: "Shipped", delivered: "Delivered", returned: "Returned", cancelled: "Cancelled" };
const TABS = ["all", "new", "accepted", "shipped", "delivered", "returned", "cancelled"] as const;
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

/** Orders with Riderzpro's own products: confirm them, ship them, mark them delivered, and record returns. */
export function HouseOrders({ initial }: { initial: HouseOrder[] }) {
  const [orders, setOrders] = useState(initial);
  const [tab, setTab] = useState<(typeof TABS)[number]>("all");
  const list = orders.filter((o) => tab === "all" || o.step === tab);
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
        {TABS.map((id) => (
          <button key={id} type="button" aria-pressed={tab === id} className={`chip ${tab === id ? "chip-active" : ""}`} onClick={() => setTab(id)}>
            {id === "all" ? "All" : LABEL[id]} <span className="ml-1 tnum">{orders.filter((o) => id === "all" || o.step === id).length}</span>
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="mt-8 text-sm text-ash">No orders here.</p>
      ) : (
        <ul className="mt-5 grid gap-3">
          {list.map((o) => <Order key={o.id} o={o} onMoved={(now) => setOrders((all) => all.map((x) => (x.id === now.id ? now : x)))} />)}
        </ul>
      )}
    </div>
  );
}

function Order({ o, onMoved }: { o: HouseOrder; onMoved: (now: HouseOrder) => void }) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const move = async (to: "confirmed" | "cancelled") => {
    setBusy(true);
    setError(null);
    try {
      onMoved((await api<{ order: HouseOrder }>(`/api/vendor/house/orders/${o.id}`, { body: { to } })).order);
      setAsking(false);
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : "Couldn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-sm font-extrabold">{o.number} <span className="ml-2 text-xs font-normal text-ash">{when(o.createdAt)}</span></p>
        <p className="text-xs font-bold text-accent">{LABEL[o.step]} · {o.payment}</p>
      </div>
      <ul className="mt-3 space-y-1 text-sm">
        {o.items.map((i, n) => (
          <li key={n} className="flex justify-between gap-3">
            <span>{i.qty} × {i.title}{i.variant ? ` (${i.variant})` : ""}{i.install ? " + installation" : ""}</span>
            <span className="tnum">{rupees(i.total)}</span>
          </li>
        ))}
      </ul>
      {o.upi && <div className="mt-3"><UpiProof upi={o.upi} /></div>}
      <p className="mt-3 text-xs text-ash">
        {o.customer.name} · <a href={`tel:+91${o.customer.phone}`} className="underline underline-offset-4">{o.customer.phone}</a>
        <br />{o.customer.address}
        {o.customer.notes && <><br />Note: {o.customer.notes}</>}
      </p>
      {o.status === "cancelled" && o.paidOnline && <p className="mt-2 text-xs text-gold">This was {o.payment.toLowerCase().replace("upi", "UPI")}. Send the money back in Admin, Orders.</p>}
      {o.step === "returned" && o.paidOnline && <p className="mt-2 text-xs text-gold">This was {o.payment.toLowerCase().replace("upi", "UPI")}. Send the money back in Admin, Orders.</p>}
      {o.openParts > 0 && (o.step === "new" || o.step === "accepted" || o.step === "shipped") && <p className="mt-2 text-xs text-gold">Another seller&apos;s part of this order is still open, so the order can&apos;t be cancelled yet.</p>}
      <OwnPartFacts own={o.own} />
      <OwnPartActions key={o.step} url={`/api/vendor/house/orders/${o.id}`} step={o.step} own={o.own} onDone={(a) => onMoved((a as { order: HouseOrder }).order)} />
      {(o.step === "new" || ((o.step === "accepted" || o.step === "shipped") && o.openParts === 0)) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {o.status === "placed" && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void move("confirmed")}>Confirm order</button>}
          {o.openParts > 0 ? null : asking ? (
            <>
              <button type="button" className="btn btn-outline btn-sm text-danger" disabled={busy} onClick={() => void move("cancelled")}>Yes, cancel this order</button>
              <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setAsking(false)}>Keep it</button>
            </>
          ) : (
            <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setAsking(true)}>Cancel order</button>
          )}
        </div>
      )}
      {o.billed && (
        <Link href={`/vendor/dashboard/orders/${o.id}/invoice`} className="btn btn-outline btn-sm mt-3">
          <FileText size={14} aria-hidden /> Bill
        </Link>
      )}
      {o.step === "delivered" &&
        (o.reviewed ? (
          <span className="ml-3 text-xs text-ash">Reviewed by the customer</span>
        ) : (
          <a href={askReviewOnWhatsApp({ number: o.number, name: o.customer.name, phone: o.customer.phone })} target="_blank" rel="noreferrer noopener" className="btn btn-outline btn-sm ml-2 mt-3">
            Ask for a review on WhatsApp
          </a>
        ))}
      {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
    </li>
  );
}
