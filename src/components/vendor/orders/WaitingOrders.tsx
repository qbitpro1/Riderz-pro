import Link from "next/link";
import { rupees } from "@/lib/format";
import type { WaitingOrderView } from "./types";
import { fmtDateTime } from "./format";

/**
 * Orders whose UPI screenshot the Riderzpro team still has to approve, above the seller's orders. Only to be
 * seen: until the money is confirmed there is nothing to accept, ship or bill. `approveAt`: for Riderzpro's own panel.
 */
export function WaitingOrders({ orders, approveAt }: { orders: WaitingOrderView[]; approveAt?: string }) {
  if (orders.length === 0) return null;
  return (
    <section aria-labelledby="waiting-orders-h" className="rounded-sm border border-gold/40 bg-gold/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="waiting-orders-h" className="font-display text-base font-extrabold">
          Waiting for payment confirmation <span className="ml-1 text-gold tnum">{orders.length}</span>
        </h2>
        {approveAt && <Link href={approveAt} className="btn btn-primary btn-sm">Approve in Admin</Link>}
      </div>
      <p className="mt-1 text-xs text-ash">
        The customer has sent a payment screenshot. {approveAt ? "Check that the money has arrived and approve it in Admin" : "Riderzpro is checking the payment"}; the order can be shipped after that. Please
        don&apos;t send anything yet.
      </p>
      <ul className="mt-4 space-y-3">
        {orders.map((o) => (
          <li key={o.number} className="card p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-display text-sm font-extrabold">{o.number} <span className="ml-2 text-xs font-normal text-ash">{fmtDateTime(o.createdAt)}</span></p>
              <p className="text-xs font-bold text-gold">Waiting for payment confirmation</p>
            </div>
            <ul className="mt-3 space-y-1 text-sm">
              {o.items.map((i, n) => (
                <li key={n} className="flex justify-between gap-3">
                  <span>{i.qty} × {i.title}{i.variant ? ` (${i.variant})` : ""}</span>
                  <span className="tnum">{rupees(i.total)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ash">{o.customerName} · {o.city}, {o.state}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
