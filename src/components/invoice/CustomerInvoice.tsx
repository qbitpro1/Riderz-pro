import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/vendor/orders/PrintButton";
import { fmtDate } from "@/components/vendor/orders/format";
import { rupees } from "@/lib/format";
import { BILL_TITLES, taxByRate, type BillKind, type BillMark, type CustomerInvoiceSnapshot } from "@/lib/invoice/gst";

/**
 * Prints only what is in .print-area, on A4, black on white whatever the site theme (dark mode included).
 * Everything else is taken out of the page, not just hidden, so it leaves no empty pages behind.
 */
const PRINT_CSS = `
@media print {
  :root { color-scheme: light; }
  html, body { background: #fff !important; }
  body *:not(:has(.print-area)):not(.print-area):not(.print-area *) { display: none !important; }
  body, body *:has(.print-area) { display: block !important; position: static !important; margin: 0 !important; padding: 0 !important; border: 0 !important; max-width: none !important; min-height: 0 !important; height: auto !important; transform: none !important; overflow: visible !important; }
  .print-area { padding: 10mm 12mm !important; zoom: 0.86; }
  .print-area, .print-area * { color: #000 !important; background: transparent !important; border-color: #000 !important; box-shadow: none !important; }
  .print-area .invoice-print { padding: 0 !important; border: 0 !important; border-radius: 0 !important; }
  .print-area .invoice-print > * + * { margin-top: 4mm !important; }
  .print-area table { min-width: 0 !important; }
  .print-area td { white-space: nowrap; }
  .print-area td:nth-child(2) { white-space: normal; }
  .print-area tr, .print-area li, .print-area footer { break-inside: avoid; }
  .print-area .page-break { padding: 0 !important; border: 0 !important; }
  .print-area .invoice-print + .page-break { break-before: page; padding-top: 10mm !important; }
  .no-print { display: none !important; }
  @page { size: A4; margin: 0; }
}
`;

/** What the page prints. Around it: the back link, the print button and the site. */
export function PrintArea({ children }: { children: ReactNode }) {
  return (
    <>
      <style>{PRINT_CSS}</style>
      <div className="print-area space-y-6">{children}</div>
    </>
  );
}

/** Frame for the invoice pages: back link, print button, then the document or a notice. */
export function InvoiceFrame({ back, backLabel, children, printable }: { back: string; backLabel: string; children: ReactNode; printable: boolean }) {
  return (
    <div className="shell space-y-6 pb-16 pt-28 md:pt-36">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link href={back} className="inline-flex items-center gap-1.5 text-xs text-ash hover:text-accent">
          <ArrowLeft size={14} aria-hidden /> {backLabel}
        </Link>
        {printable && <PrintButton />}
      </div>
      <PrintArea>{children}</PrintArea>
    </div>
  );
}

export function InvoiceNotice({ title, body }: { title: string; body: string }) {
  return (
    <div className="no-print card p-6 text-sm">
      <h1 className="font-display text-xl font-extrabold uppercase">{title}</h1>
      <p className="mt-2 text-ash">{body}</p>
    </div>
  );
}

const pct = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)}%`;

/** Cancelled or returned since the bill was made: said on top of it, on screen and in print. */
export function BillMarkNote({ mark, what }: { mark: BillMark | null; what: string }) {
  if (!mark) return null;
  const on = mark.at ? ` on ${fmtDate(mark.at)}` : "";
  return (
    <p className="rounded-sm border-2 border-danger/60 px-3 py-2 text-center font-display text-lg font-extrabold uppercase text-danger">
      {mark.state === "cancelled" ? `Cancelled${on}. This ${what} is not valid.` : `Goods returned${on}`}
    </p>
  );
}

/** One bill as issued: Riderzpro's tax invoice, or a seller's tax invoice, bill of supply or order receipt. */
export function CustomerInvoice({ inv, kind = "invoice", mark = null }: { inv: CustomerInvoiceSnapshot; kind?: BillKind; mark?: BillMark | null }) {
  const { supplier: s, buyer: b, intraState: intra } = inv;
  const tax = kind === "invoice";
  const receipt = kind === "receipt";
  const title = BILL_TITLES[kind];
  const rates = tax ? taxByRate(inv.lines) : [];
  const num = "px-2 py-1.5 text-right tnum";
  const head = "px-2 py-2 font-bold";
  const unit = (l: (typeof inv.lines)[number]) => `${l.qty}${l.kind === "goods" ? ` ${l.qty === 1 ? "pc" : "pcs"}` : ""}`;
  const less = (l: (typeof inv.lines)[number]) => (l.discount ? <span className="block text-dim">Less coupon {inv.coupon?.code ?? ""}: −{rupees(l.discount)}</span> : null);

  return (
    <article className="invoice-print card space-y-5 p-5 text-sm md:p-8" aria-labelledby="inv-h">
      <BillMarkNote mark={mark} what={title.toLowerCase()} />
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-tint/15 pb-4">
        <div>
          <p className="font-display text-xl font-extrabold">{s.tradeName}</p>
          <h1 id="inv-h" className="mt-1 font-display text-2xl font-extrabold uppercase">{title}</h1>
          {!receipt && <p className="mt-1 text-xs text-ash">Original for recipient</p>}
        </div>
        <dl className="text-xs sm:text-right">
          <div><dt className="inline text-dim">{receipt ? "Receipt no. " : tax ? "Invoice no. " : "Bill no. "}</dt><dd className="inline font-bold tnum">{inv.number}</dd></div>
          <div><dt className="inline text-dim">Date </dt><dd className="inline tnum">{fmtDate(inv.issuedAt)}</dd></div>
          <div><dt className="inline text-dim">Order </dt><dd className="inline tnum">{inv.order.number} · {fmtDate(inv.order.placedAt)}</dd></div>
        </dl>
      </header>

      <div className="grid gap-5 sm:grid-cols-2 print:grid-cols-2">
        <div>
          <h2 className="eyebrow mb-2">Sold by</h2>
          <p className="font-semibold">{s.legalName}</p>
          {s.address && <p className="mt-1 text-ash">{s.address}</p>}
          {s.state && <p className="text-ash">{s.state}{!receipt && s.stateCode ? ` (state code ${s.stateCode})` : ""}</p>}
          {s.gstin && <p className="mt-1 text-xs">GSTIN <span className="font-bold tnum">{s.gstin}</span></p>}
          {kind === "supply" && <p className="mt-1 text-xs">Not registered for GST</p>}
          {(s.email || s.phone) && <p className="mt-1 text-xs text-ash">{[s.email, s.phone].filter(Boolean).join(" · ")}</p>}
        </div>
        <div>
          <h2 className="eyebrow mb-2">{inv.shop ? "Billed to" : "Billed and shipped to"}</h2>
          <p className="font-semibold">{b.name}</p>
          <p className="mt-1 text-ash">
            {b.address}
            {b.city && (
              <>
                <br />
                {b.city}, {b.state} {b.pincode}
              </>
            )}
          </p>
          <p className="mt-1 text-xs tnum">+91 {b.phone}</p>
          {!receipt && (
            <p className="mt-1 text-xs">
              Place of supply: <span className="font-semibold">{inv.placeOfSupply.state}{inv.placeOfSupply.code ? ` (state code ${inv.placeOfSupply.code})` : ""}</span>
            </p>
          )}
        </div>
      </div>

      {/* Phones: one block per item, so nothing has to be scrolled sideways. Print always gets the table. */}
      <ul className="divide-y divide-tint/10 border-y border-tint/10 sm:hidden print:hidden">
        {inv.lines.map((l, i) => (
          <li key={i} className="flex justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className="font-semibold">{l.title}</p>
              <div className="mt-0.5 space-y-0.5 text-xs text-ash tnum">
                {l.variant && <p className="text-dim">{l.variant}</p>}
                <p>{unit(l)} × {rupees(l.rate)}{!receipt && l.hsn ? ` · ${l.kind === "goods" ? "HSN" : "SAC"} ${l.hsn}` : ""}</p>
                {less(l)}
                {tax && (
                  <p>
                    Taxable {rupees(l.taxable)} · {intra ? `CGST ${pct(l.gstRate / 2)} ${rupees(l.cgst)} · SGST ${pct(l.gstRate / 2)} ${rupees(l.sgst)}` : `IGST ${pct(l.gstRate)} ${rupees(l.igst)}`}
                  </p>
                )}
              </div>
            </div>
            <span className="shrink-0 font-bold tnum">{rupees(l.amount)}</span>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto sm:block print:block">
        <table className="w-full min-w-[42rem] text-left text-xs">
          <thead>
            <tr className="border-b border-tint/15 text-dim">
              <th scope="col" className="py-2 pr-2 font-bold">#</th>
              <th scope="col" className="py-2 pr-2 font-bold">Description</th>
              {!receipt && <th scope="col" className={head}>HSN/SAC</th>}
              <th scope="col" className={`${head} text-right`}>Qty</th>
              <th scope="col" className={`${head} text-right`}>Price{tax ? " incl. GST" : ""}</th>
              {tax && <th scope="col" className={`${head} text-right`}>Taxable value</th>}
              {tax && (intra ? (
                <>
                  <th scope="col" className={`${head} text-right`}>CGST</th>
                  <th scope="col" className={`${head} text-right`}>SGST</th>
                </>
              ) : (
                <th scope="col" className={`${head} text-right`}>IGST</th>
              ))}
              <th scope="col" className="py-2 pl-2 text-right font-bold">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-tint/8">
            {inv.lines.map((l, i) => (
              <tr key={i} className="align-top">
                <td className="py-1.5 pr-2 tnum">{i + 1}</td>
                <td className="py-1.5 pr-2">
                  {l.title}
                  {l.variant && <span className="block text-dim">{l.variant}</span>}
                  {less(l)}
                </td>
                {!receipt && <td className="px-2 py-1.5 tnum">{l.hsn || "—"}</td>}
                <td className={`${num} whitespace-nowrap`}>{unit(l)}</td>
                <td className={num}>{rupees(l.rate)}</td>
                {tax && <td className={num}>{rupees(l.taxable)}</td>}
                {tax && (intra ? (
                  <>
                    <td className={num}>{rupees(l.cgst)} <span className="text-dim">({pct(l.gstRate / 2)})</span></td>
                    <td className={num}>{rupees(l.sgst)} <span className="text-dim">({pct(l.gstRate / 2)})</span></td>
                  </>
                ) : (
                  <td className={num}>{rupees(l.igst)} <span className="text-dim">({pct(l.gstRate)})</span></td>
                ))}
                <td className="py-1.5 pl-2 text-right font-bold tnum">{rupees(l.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-5 sm:grid-cols-[1fr_16rem] print:grid-cols-[1fr_16rem]">
        <div className="space-y-2 text-xs">
          <p>
            <span className="text-dim">Amount in words: </span>
            <span className="font-semibold">{inv.amountInWords}</span>
          </p>
          {rates.length > 1 && (
            <table className="text-left">
              <thead>
                <tr className="text-dim">
                  <th scope="col" className="pr-4 font-bold">GST rate</th>
                  <th scope="col" className="pr-4 text-right font-bold">Taxable</th>
                  <th scope="col" className="text-right font-bold">Tax</th>
                </tr>
              </thead>
              <tbody>
                {rates.map((r) => (
                  <tr key={r.rate}>
                    <td className="pr-4 tnum">{pct(r.rate)}{intra ? " (CGST + SGST)" : " (IGST)"}</td>
                    <td className="pr-4 text-right tnum">{rupees(r.taxable)}</td>
                    <td className="text-right tnum">{rupees(r.cgst + r.sgst + r.igst)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {tax && <p className="text-dim">Tax payable on reverse charge: No.</p>}
        </div>
        <dl className="space-y-1 text-xs">
          {tax && <div className="flex justify-between gap-4"><dt className="text-dim">Taxable value</dt><dd className="tnum">{rupees(inv.totals.taxable)}</dd></div>}
          {tax && (intra ? (
            <>
              <div className="flex justify-between gap-4"><dt className="text-dim">CGST</dt><dd className="tnum">{rupees(inv.totals.cgst)}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-dim">SGST</dt><dd className="tnum">{rupees(inv.totals.sgst)}</dd></div>
            </>
          ) : (
            <div className="flex justify-between gap-4"><dt className="text-dim">IGST</dt><dd className="tnum">{rupees(inv.totals.igst)}</dd></div>
          ))}
          <div className="flex justify-between gap-4 border-t border-tint/15 pt-1 text-sm font-bold"><dt>Total</dt><dd className="tnum">{rupees(inv.totals.amount)}</dd></div>
        </dl>
      </div>

      {inv.sellerItems.length > 0 && (
        <section aria-labelledby="sellers-h" className="space-y-1 border-t border-dashed border-tint/30 pt-3 text-xs">
          <h2 id="sellers-h" className="eyebrow">Not on this bill</h2>
          <p className="text-dim">These items in the same order have their own bill from their seller. Order total {rupees(inv.order.total)}.</p>
          <ul className="divide-y divide-tint/8">
            {inv.sellerItems.map((i, n) => (
              <li key={n} className="flex justify-between gap-4 py-1">
                <span>
                  {i.title}
                  {i.variant ? ` (${i.variant})` : ""} × {i.qty}, sold by {i.seller}
                </span>
                <span className="tnum">{rupees(i.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="flex flex-wrap items-end justify-between gap-6 border-t border-tint/15 pt-4 text-xs text-dim">
        <div className="max-w-sm space-y-1">
          {tax && <p>Prices include GST.</p>}
          {kind === "supply" && <p>The seller is not registered for GST, so no tax is charged.</p>}
          {receipt && <p>This is a receipt for your order, not a tax invoice.</p>}
          <p>Made by a computer and issued electronically.</p>
        </div>
        {!receipt && (
          <div className="ml-auto text-right">
            <p>For {s.tradeName}</p>
            <p className="mt-9 border-t border-tint/30 pt-1">Authorised signatory</p>
          </div>
        )}
      </footer>
    </article>
  );
}
