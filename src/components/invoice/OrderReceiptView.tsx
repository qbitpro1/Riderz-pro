import { fmtDate } from "@/components/vendor/orders/format";
import { rupees } from "@/lib/format";
import type { BillMark } from "@/lib/invoice/gst";
import type { OrderReceipt } from "@/lib/invoice/receipt";
import { BillMarkNote } from "./CustomerInvoice";

/** The order receipt, in the invoice's frame and print style (class invoice-print). Nothing on it is about tax. */
export function OrderReceiptView({ r, mark = null }: { r: OrderReceipt; mark?: BillMark | null }) {
  const sum = (label: string, value: string, strong = false) => (
    <div className={`flex justify-between gap-4 ${strong ? "border-t border-tint/15 pt-2 text-base font-bold" : ""}`}>
      <dt className={strong ? "" : "text-dim"}>{label}</dt>
      <dd className="tnum">{value}</dd>
    </div>
  );
  return (
    <article className="invoice-print card space-y-6 p-5 text-sm md:p-8" aria-labelledby="inv-h">
      <BillMarkNote mark={mark} what="receipt" />
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-tint/15 pb-4">
        <h1 id="inv-h" className="font-display text-2xl font-extrabold uppercase">Order receipt</h1>
        <dl className="text-xs sm:text-right">
          <div><dt className="inline text-dim">Order </dt><dd className="inline font-bold tnum">{r.number}</dd></div>
          <div><dt className="inline text-dim">Date </dt><dd className="inline tnum">{fmtDate(r.placedAt)}</dd></div>
        </dl>
      </header>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <h2 className="eyebrow mb-2">From</h2>
          <p className="font-semibold">{r.from.name}</p>
          <p className="mt-1 text-xs text-ash">{r.from.email} · {r.from.phone}</p>
        </div>
        <div>
          <h2 className="eyebrow mb-2">Deliver to</h2>
          <p className="font-semibold">{r.buyer.name}</p>
          <p className="mt-1 text-ash">
            {r.buyer.address}
            <br />
            {r.buyer.city}, {r.buyer.state} {r.buyer.pincode}
          </p>
          <p className="mt-1 text-xs tnum">+91 {r.buyer.phone}</p>
        </div>
      </div>

      <ul className="divide-y divide-tint/10 border-y border-tint/10">
        {r.items.map((i, n) => (
          <li key={n} className="flex items-start justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className="font-semibold">{i.title}</p>
              {i.variant && <p className="text-xs text-dim">{i.variant}</p>}
              <p className="mt-0.5 text-xs text-ash tnum">
                {i.qty} × {rupees(i.unitPrice)}
                {i.installPrice > 0 && ` + installation ${rupees(i.installPrice)}`}
              </p>
              {i.seller && <p className="text-xs text-dim">Sold by {i.seller}</p>}
            </div>
            <span className="shrink-0 font-semibold tnum">{rupees(i.amount)}</span>
          </li>
        ))}
      </ul>

      <dl className="ml-auto max-w-xs space-y-1.5">
        {sum("Items", rupees(r.subtotal))}
        {sum("Delivery", r.delivery ? rupees(r.delivery) : "Free")}
        {(r.discount > 0 || r.couponCode) && sum(r.couponCode ? `Coupon ${r.couponCode}` : "Discount", r.discount ? `−${rupees(r.discount)}` : "Free delivery")}
        {sum("Total", rupees(r.total), true)}
      </dl>
      {r.payment && <p><span className="text-dim">Payment: </span>{r.payment}</p>}
      <p className="border-t border-tint/15 pt-4 text-xs text-dim">Keep this receipt for returns and warranty claims. It is made by a computer and needs no signature.</p>
    </article>
  );
}
