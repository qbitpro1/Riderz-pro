import Link from "next/link";
import { rupees } from "@/lib/format";
import type { houseOverview } from "@/lib/server/house-store";

const B = "/vendor/dashboard";

export function HouseOverview({ data: { products: p, orders: o } }: { data: Awaited<ReturnType<typeof houseOverview>> }) {
  const tiles = [
    { label: "New orders to confirm", value: o.fresh, href: `${B}/orders`, hot: o.fresh > 0 },
    { label: "Orders to deliver", value: o.open, href: `${B}/orders` },
    { label: "Delivered sales, 30 days", value: rupees(o.sold30), href: `${B}/orders` },
    { label: "Products on sale", value: p.selling, href: `${B}/products?state=selling` },
    { label: "Coming soon", value: p.soon, href: `${B}/products?state=soon` },
    { label: "Low stock", value: p.low, href: `${B}/inventory?state=low`, hot: p.low > 0 },
    { label: "Out of stock", value: p.out, href: `${B}/inventory?state=out`, hot: p.out > 0 },
    { label: "Without a price", value: p.noPrice, href: `${B}/pricing?state=no_price` },
  ];
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Overview</p>
        <h1 className="display-3 mt-1">RIDERZPRO STORE</h1>
        <p className="mt-2 max-w-2xl text-sm text-ash">Riderzpro&apos;s own {p.all.toLocaleString("en-IN")} products. What you change here shows in the shop and the app at once.</p>
      </div>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <li key={t.label}>
            <Link href={t.href} className={`card card-hover block h-full p-4 ${t.hot ? "border-accent/50" : ""}`}>
              <span className="block text-xs text-ash">{t.label}</span>
              <span className={`mt-1 block font-display text-2xl font-extrabold tnum ${t.hot ? "text-accent" : ""}`}>{typeof t.value === "number" ? t.value.toLocaleString("en-IN") : t.value}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="card p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow">Latest orders</p>
          <Link href={`${B}/orders`} className="text-xs text-accent underline underline-offset-4">All orders</Link>
        </div>
        {o.recent.length === 0 ? <p className="mt-3 text-sm text-ash">None yet.</p> : (
          <ul className="mt-3 divide-y divide-tint/8 text-sm">
            {o.recent.map((x) => <li key={x.id} className="flex justify-between gap-3 py-2"><span>{x.number} · {x.items[0]?.title}{x.items.length > 1 ? ` + ${x.items.length - 1} more` : ""}</span><span className="tnum">{rupees(x.subtotal)}</span></li>)}
          </ul>
        )}
      </div>
    </div>
  );
}
