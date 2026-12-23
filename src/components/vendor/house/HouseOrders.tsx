"use client";

import { useState } from "react";
import { rupees } from "@/lib/format";
import { api, ApiFailure } from "@/lib/vendor/client";
import type { HouseOrder } from "@/lib/server/house-store";

const TABS = [["all", "All"], ["placed", "New"], ["confirmed", "To deliver"], ["completed", "Delivered"], ["cancelled", "Cancelled"]] as const;
const LABEL: Record<HouseOrder["status"], string> = { placed: "New", confirmed: "To deliver", completed: "Delivered", cancelled: "Cancelled" };
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

/** Orders with Riderzpro's own products: confirm them, then mark them delivered. */
export function HouseOrders({ initial }: { initial: HouseOrder[] }) {
  const [orders, setOrders] = useState(initial);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("all");
  const list = orders.filter((o) => tab === "all" || o.status === tab);
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} className={`chip ${tab === id ? "chip-active" : ""}`} onClick={() => setTab(id)}>
            {label} <span className="ml-1 tnum opacity-70">{orders.filter((o) => id === "all" || o.status === id).length}</span>
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="mt-8 text-sm text-ash">No orders here.</p>
      ) : (
        <ul className="mt-5 grid gap-3">
          {list.map((o) => <Order key={o.id} o={o} onMoved={(status) => setOrders((all) => all.map((x) => (x.id === o.id ? { ...x, status, payment: status === "completed" && x.payment === "Cash on delivery" ? "Cash collected" : x.payment } : x)))} />)}
        </ul>
      )}
    </div>
  );
}

function Order({ o, onMoved }: { o: HouseOrder; onMoved: (s: HouseOrder["status"]) => void }) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const move = async (to: "confirmed" | "completed" | "cancelled") => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/vendor/house/orders/${o.id}`, { method: "POST", body: { to } });
      onMoved(to);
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
        <p className="text-xs font-bold text-accent">{LABEL[o.status]} · {o.payment}</p>
      </div>
      <ul className="mt-3 space-y-1 text-sm">
        {o.items.map((i, n) => (
          <li key={n} className="flex justify-between gap-3">
            <span>{i.qty} × {i.title}{i.variant ? ` (${i.variant})` : ""}{i.install ? " + installation" : ""}</span>
            <span className="tnum">{rupees(i.total)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-ash">
        {o.customer.name} · <a href={`tel:+91${o.customer.phone}`} className="underline underline-offset-4">{o.customer.phone}</a>
        <br />{o.customer.address}
        {o.customer.notes && <><br />Note: {o.customer.notes}</>}
      </p>
      {o.status === "cancelled" && o.payment === "Paid online" && <p className="mt-2 text-xs text-gold">This was paid online. Send the money back in Admin, Orders.</p>}
      {o.openParts > 0 && (o.status === "placed" || o.status === "confirmed") && <p className="mt-2 text-xs text-gold">Another seller&apos;s part of this order is still open. It can be marked delivered or cancelled after that.</p>}
      {(o.status === "placed" || o.status === "confirmed") && (
        <div className="mt-3 flex flex-wrap gap-2">
          {o.status === "placed" && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void move("confirmed")}>Confirm order</button>}
          {o.status === "confirmed" && o.openParts === 0 && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void move("completed")}>Mark delivered</button>}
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
      {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
    </li>
  );
}
