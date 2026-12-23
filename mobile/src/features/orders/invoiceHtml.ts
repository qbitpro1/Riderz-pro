import type { Invoice, Receipt } from "@contract";
import { rupees } from "@/lib/money";
import { day } from "./words";

/** Names and addresses are typed by people, so nothing goes into the page as it is. */
export const safe = (v: string | number | null | undefined): string => String(v ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

const CSS = `body{font:13px/1.5 -apple-system,Roboto,sans-serif;color:#111;margin:28px}h1{font-size:20px;margin:0 0 4px}.two{display:flex;gap:32px;margin:18px 0}.two>div{flex:1}
table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border-bottom:1px solid #ddd;padding:6px 4px;text-align:left;vertical-align:top}td:nth-child(n+3),th:nth-child(n+3){text-align:right}small{color:#555}.sum{text-align:right}.sum b{font-size:16px}`;

/** The invoice as a printable page. Every figure is the one on the issued invoice. */
export function invoiceHtml(i: Invoice): string {
  const rows = i.lines
    .map((l) => `<tr><td>${safe(l.title)}${l.variant ? `<br><small>${safe(l.variant)}</small>` : ""}</td><td>${safe(l.hsn)}</td><td>${l.qty}</td><td>${rupees(l.rate)}</td><td>${rupees(l.taxable)}</td><td>${l.gstRate}%</td><td>${rupees(l.cgst + l.sgst + l.igst)}</td><td>${rupees(l.amount)}</td></tr>`)
    .join("");
  const tax = i.intraState ? `<p>CGST ${rupees(i.totals.cgst)} · SGST ${rupees(i.totals.sgst)}</p>` : `<p>IGST ${rupees(i.totals.igst)}</p>`;
  const s = i.supplier;
  const b = i.buyer;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${CSS}</style></head><body><h1>Tax invoice</h1><div>${safe(i.number)} · ${day(i.issuedAt)}<br>Order ${safe(i.order.number)} · ${day(i.order.placedAt)}</div>
<div class="two"><div><b>${safe(s.legalName)}</b><br>${safe(s.address)}<br>GSTIN ${safe(s.gstin)}<br>${safe(s.state)}</div><div><b>${safe(b.name)}</b><br>${safe(b.address)}<br>${safe(b.city)}, ${safe(b.state)} ${safe(b.pincode)}<br>${safe(b.phone)}</div></div>
<div>Place of supply: ${safe(i.placeOfSupply.state)}${i.placeOfSupply.code ? ` (${safe(i.placeOfSupply.code)})` : ""}</div>
<table><tr><th>Item</th><th>HSN</th><th>Qty</th><th>Rate</th><th>Taxable</th><th>GST</th><th>Tax</th><th>Amount</th></tr>${rows}</table>
<div class="sum"><p>Taxable ${rupees(i.totals.taxable)}</p>${tax}${i.coupon ? `<p>Includes coupon ${safe(i.coupon.code)}: −${rupees(i.coupon.discount)}</p>` : ""}<p><b>Total ${rupees(i.totals.amount)}</b></p><p>${safe(i.amountInWords)}</p></div>
${i.sellerItems.length ? `<p><small>Sold and invoiced by their sellers: ${i.sellerItems.map((x) => `${safe(x.title)} (${safe(x.seller)})`).join(", ")}</small></p>` : ""}</body></html>`;
}

/** The order receipt as a printable page. Nothing on it is about tax. */
export function receiptHtml(r: Receipt): string {
  const rows = r.items
    .map((i) => `<tr><td>${safe(i.title)}<br><small>${[i.variant, i.seller ? `Sold by ${i.seller}` : null, i.installPrice > 0 ? `Installation ${rupees(i.installPrice)}` : null].filter(Boolean).map(safe).join(" · ")}</small></td><td>${i.qty}</td><td>${rupees(i.unitPrice)}</td><td>${rupees(i.amount)}</td></tr>`)
    .join("");
  const b = r.buyer;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${CSS}</style></head><body><h1>Order receipt</h1><div>${safe(r.number)} · ${day(r.placedAt)}</div>
<div class="two"><div><b>${safe(r.from.name)}</b><br>${safe(r.from.email)}<br>${safe(r.from.phone)}</div><div><b>${safe(b.name)}</b><br>${safe(b.address)}<br>${safe(b.city)}, ${safe(b.state)} ${safe(b.pincode)}<br>${safe(b.phone)}</div></div>
<table><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr>${rows}</table>
<div class="sum"><p>Products ${rupees(r.subtotal)}</p>${r.discount > 0 ? `<p>${r.couponCode ? `Coupon ${safe(r.couponCode)}` : "Discount"} −${rupees(r.discount)}</p>` : ""}<p>Delivery ${r.delivery ? rupees(r.delivery) : "Free"}</p><p><b>Total ${rupees(r.total)}</b></p><p>${safe(r.payment)}</p></div></body></html>`;
}
