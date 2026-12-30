import type { Metadata } from "next";
import Link from "next/link";
import { ORDER_STATUSES, ORDER_STATUS_LABELS, type OrderStatus } from "@/components/admin/orders/types";
import { fmtDateTime, STATUS_TONE } from "@/components/vendor/orders/format";
import { cityLine, rupees } from "@/lib/format";
import { ADMIN_ORDERS_PER_PAGE, listAdminOrders } from "@/lib/server/orders";
import { VENDOR_ORDER_LABELS } from "@/lib/vendor/types";
import { PAYMENT_STATUS_LABELS } from "@/lib/payments/types";
import { PAYMENT_TONE } from "@/components/admin/orders/PaymentCard";
import { DeleteOrder } from "@/components/admin/orders/DeleteOrder";
import { can } from "@/lib/admin/roles";
import { adminPage } from "@/lib/server/admin-auth";
import { upiToCheckCount } from "@/lib/server/upi";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Orders",
  description: "Internal order list.",
  robots: { index: false, follow: false, nocache: true },
};

const ORDER_TONE: Record<OrderStatus, string> = {
  placed: "text-gold border-gold/40",
  confirmed: "text-accent border-accent/40",
  completed: "text-accent border-accent/40",
  cancelled: "text-danger border-danger/40",
};

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; page?: string; upi?: string }> }) {
  const me = await adminPage("orders.view", "/admin/orders");
  const sp = await searchParams;
  const status = ORDER_STATUSES.find((s) => s === sp.status);
  const q = (sp.q ?? "").slice(0, 80);
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const upi = sp.upi === "1";
  const [{ orders, total, counts }, toCheck] = await Promise.all([listAdminOrders({ status, q, page, upiToCheck: upi }), upiToCheckCount()]);
  const pages = Math.max(1, Math.ceil(total / ADMIN_ORDERS_PER_PAGE));
  const href = (s?: string, p = 1) => `/admin/orders?${new URLSearchParams({ ...(s ? { status: s } : {}), ...(q ? { q } : {}), ...(upi ? { upi: "1" } : {}), ...(p > 1 ? { page: String(p) } : {}) }).toString()}`;
  const all = Object.values(counts).reduce((n, c) => n + c, 0);

  return (
    <section className="section pt-24 md:pt-32">
      <div className="shell">
        <p className="eyebrow mb-3">Internal · not indexed</p>
        <h1 className="display-2">ORDERS</h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ash">
          Every order placed on the site, newest first, with each seller&apos;s part and its status.
        </p>

        {(toCheck > 0 || upi) && (
          <p role="status" className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-sm border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-chalk">
            <span>{toCheck === 0 ? "No UPI payment is waiting for you." : `${toCheck} UPI payment${toCheck === 1 ? "" : "s"} to check.`}</span>
            <Link href={upi ? "/admin/orders" : "/admin/orders?upi=1"} className="font-semibold text-accent underline underline-offset-4">{upi ? "Show all orders" : "Show them"}</Link>
          </p>
        )}

        <form action="/admin/orders" method="get" role="search" className="mt-6 flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-64">
            <label className="label" htmlFor="q">Search</label>
            <input id="q" name="q" defaultValue={q} className="field" placeholder="Order number, name or mobile" maxLength={80} />
          </div>
          {status && <input type="hidden" name="status" value={status} />}
          {upi && <input type="hidden" name="upi" value="1" />}
          <button type="submit" className="btn btn-primary btn-sm">Search</button>
        </form>

        <nav aria-label="Filter by status" className="mt-4 flex flex-wrap gap-2">
          <Link href={href()} className={`chip ${!status ? "chip-active" : ""}`}>All <span className="tnum">{all}</span></Link>
          {ORDER_STATUSES.map((s) => (
            <Link key={s} href={href(s)} className={`chip ${status === s ? "chip-active" : ""}`}>{ORDER_STATUS_LABELS[s]} <span className="tnum">{counts[s] ?? 0}</span></Link>
          ))}
        </nav>

        {orders.length === 0 ? (
          <p className="card mt-8 p-8 text-center text-sm text-ash">No orders match.</p>
        ) : (
          <ul className="mt-8 space-y-3">
            {orders.map((o) => (
              <li key={o.id} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/admin/orders/${o.id}`} className="font-display text-lg font-bold hover:text-accent">{o.number}</Link>
                    <p className="text-xs text-dim">{fmtDateTime(o.createdAt)}</p>
                    <p className="mt-1 text-sm">{o.customerName} · <span className="tnum">+91 {o.customerPhone}</span></p>
                    <p className="text-xs text-ash">{cityLine(o)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-xl font-extrabold tnum">{rupees(o.total)}</p>
                    <span className={`chip mt-1 bg-transparent ${ORDER_TONE[o.status]}`}>{ORDER_STATUS_LABELS[o.status]}</span>
                    {o.paymentMethod === "online" && (
                      <span className={`chip mt-1 ml-1 bg-transparent ${PAYMENT_TONE[o.paymentStatus]}`}>{o.upi === "submitted" ? "Check UPI payment" : `${o.upi ? "UPI · " : ""}${PAYMENT_STATUS_LABELS[o.paymentStatus]}`}</span>
                    )}
                    {o.paymentMethod === "cod" && (
                      <span className={`chip mt-1 ml-1 bg-transparent ${o.paymentStatus === "paid" ? PAYMENT_TONE.paid : "border-gold/40 text-gold"}`}>
                        {o.paymentStatus === "paid" ? "COD · paid" : "Cash on delivery"}
                      </span>
                    )}
                  </div>
                </div>
                <ul className="mt-3 flex flex-wrap gap-2 border-t border-tint/8 pt-3 text-xs">
                  {o.houseItems.length > 0 && <li className="chip bg-transparent">Riderzpro · {o.houseItems.length} item{o.houseItems.length === 1 ? "" : "s"}</li>}
                  {o.parts.map((p) => (
                    <li key={p.id} className={`chip bg-transparent ${STATUS_TONE[p.status]}`}>
                      {p.storeName} · {VENDOR_ORDER_LABELS[p.status]}
                    </li>
                  ))}
                  {can(me.role, "orders.delete") && (
                    <li className="ml-auto">
                      <DeleteOrder id={o.id} number={o.number} customer={o.customerName} total={o.total} paid={o.paymentMethod === "online" && (o.paymentStatus === "paid" || o.paymentStatus === "partially_refunded")} />
                    </li>
                  )}
                </ul>
              </li>
            ))}
          </ul>
        )}
        {pages > 1 && (
          <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-3 text-sm">
            {page > 1 ? <Link href={href(status, page - 1)} className="btn btn-outline btn-sm">Newer</Link> : <span />}
            <span className="text-ash tnum">Page {Math.min(page, pages)} of {pages} · {total} orders</span>
            {page < pages ? <Link href={href(status, page + 1)} className="btn btn-outline btn-sm">Older</Link> : <span />}
          </nav>
        )}
      </div>
    </section>
  );
}
