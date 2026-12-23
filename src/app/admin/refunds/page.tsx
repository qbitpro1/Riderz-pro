import type { Metadata } from "next";
import Link from "next/link";
import { StrayDone } from "@/components/admin/orders/StrayDone";
import { fmtDateTime } from "@/components/vendor/orders/format";
import { can } from "@/lib/admin/roles";
import { paiseToText } from "@/lib/payments/types";
import { adminPage } from "@/lib/server/admin-auth";
import { moneyToReturn, type MoneyDue } from "@/lib/server/payments";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Refunds", robots: { index: false, follow: false, nocache: true } };

const WHY: Record<MoneyDue["kind"], string> = {
  cancelled: "The order is cancelled and its payment hasn't been returned.",
  part: "Part of the order was cancelled or returned.",
  second: "The order was paid twice. This is the second payment.",
  wrong_amount: "This payment isn't the order's amount, so the order doesn't count as paid by it.",
};

/** Online money that has to go back. Nothing here is refunded by itself. */
export default async function RefundsPage() {
  const me = await adminPage("orders.view", "/admin/refunds");
  const due = await moneyToReturn();
  return (
    <section className="section pt-24 md:pt-32">
      <div className="shell">
        <Link href="/admin" className="text-xs text-ash underline underline-offset-4 hover:text-accent">Admin</Link>
        <p className="eyebrow mb-3 mt-4">Internal · not indexed</p>
        <h1 className="display-2">REFUNDS</h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ash">
          Online payments that have to go back to the customer, oldest first. Nothing is refunded by itself.
        </p>
        {due.length === 0 ? (
          <p className="card mt-8 p-8 text-center text-sm text-ash">Nothing to return.</p>
        ) : (
          <ul className="mt-8 space-y-3">
            {due.map((d) => (
              <li key={d.strayId ?? d.orderId} className="card flex flex-wrap items-start justify-between gap-4 p-4">
                <div className="min-w-0">
                  <Link href={`/admin/orders/${d.orderId}`} className="font-display text-lg font-bold hover:text-accent">{d.number}</Link>
                  <p className="mt-1 text-sm">{WHY[d.kind]}</p>
                  <p className="mt-1 break-all text-xs text-dim">{fmtDateTime(d.at)}{d.paymentId ? ` · ${d.paymentId}` : ""}</p>
                </div>
                <div className="sm:text-right">
                  <p className="font-display text-xl font-extrabold tnum">{paiseToText(d.amountPaise)}</p>
                  {!d.strayId && <Link href={`/admin/orders/${d.orderId}`} className="btn btn-primary btn-sm mt-2">Open to refund</Link>}
                </div>
                {d.strayId && (
                  <div className="basis-full border-t border-tint/8 pt-3">
                    <p className="text-xs text-ash">Refund this payment in the Razorpay dashboard. It leaves this list when Razorpay reports the refund, or when you mark it here.</p>
                    {can(me.role, "refunds") && <StrayDone id={d.strayId} />}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
