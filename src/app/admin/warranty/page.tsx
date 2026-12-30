import type { Metadata } from "next";
import Link from "next/link";
import { RegistrationCard } from "@/components/admin/warranty/RegistrationCard";
import { WarrantySettingsForm } from "@/components/admin/warranty/WarrantySettingsForm";
import { can } from "@/lib/admin/roles";
import { couponOffer } from "@/lib/coupons/types";
import { adminPage } from "@/lib/server/admin-auth";
import { listCoupons } from "@/lib/server/coupons";
import { warrantySetting } from "@/lib/server/site-settings";
import { LIST_MAX, listRegistrations, registrationCounts } from "@/lib/server/warranty";
import { shopLabel, SHOPS } from "@/lib/warranty/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Product registrations", robots: { index: false, follow: false, nocache: true } };

const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-10 font-display text-sm font-extrabold uppercase tracking-[0.08em] text-ash">{children}</h2>;

export default async function AdminWarrantyPage({ searchParams }: { searchParams: Promise<{ q?: string; offers?: string }> }) {
  const me = await adminPage("customers", "/admin/warranty");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const offersOnly = sp.offers === "1";
  const [counts, items, setting, coupons] = await Promise.all([registrationCounts(), listRegistrations({ q, offersOnly }), warrantySetting(), listCoupons()]);
  const figures: [string, number][] = [["Registrations", counts.total], ["Last 7 days", counts.week], ["People who agreed to offers", counts.offers]];
  return (
    <section className="section pt-24 md:pt-32">
      <div className="shell max-w-5xl">
        <Link href="/admin" className="text-xs text-ash underline underline-offset-4 hover:text-accent">Admin</Link>
        <p className="eyebrow mb-3 mt-4">Internal · not indexed</p>
        <h1 className="display-2">PRODUCT REGISTRATIONS</h1>
        <p className="mt-3 text-sm text-ash">
          People who registered a product on <Link href="/warranty" className="underline hover:text-accent">/warranty</Link>, wherever they bought it. Send offers only to those who agreed.
        </p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-3">
          {figures.map(([label, n]) => (
            <li key={label} className="card p-4">
              <p className="text-xs text-ash">{label}</p>
              <p className="tnum mt-1 font-display text-2xl font-extrabold">{n.toLocaleString("en-IN")}</p>
            </li>
          ))}
        </ul>
        {counts.shops.length > 0 && <p className="mt-3 text-sm text-ash">Bought from: {counts.shops.map((s) => `${shopLabel(s.shop)} ${s.n.toLocaleString("en-IN")}`).join(" · ")}</p>}
        {can(me.role, "reports") && counts.offers > 0 && (
          // A file, not a page: no client navigation.
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a href="/api/admin/warranty/export" className="btn btn-outline btn-sm mt-4">Download WhatsApp offers list</a>
        )}

        <H>Registered products</H>
        <form method="get" className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <input name="q" defaultValue={q} aria-label="Search" placeholder="Name, number, model or order" className="field h-10 w-full sm:w-72" maxLength={80} />
          <label className="flex items-center gap-2"><input type="checkbox" name="offers" value="1" defaultChecked={offersOnly} className="h-4 w-4 accent-[var(--accent)]" /> Agreed to offers</label>
          <button type="submit" className="btn btn-outline btn-sm">Show</button>
        </form>
        <div className="mt-4 space-y-3">
          {items.length === 0 ? <p className="text-sm text-ash">{q || offersOnly ? "Nothing matches." : "Nobody has registered yet."}</p> : items.map((r) => <RegistrationCard key={r.id} r={r} />)}
        </div>
        {items.length === LIST_MAX && <p className="mt-3 text-xs text-ash">The newest {LIST_MAX} are shown. Search to find an older one.</p>}

        <H>Warranty and coupon</H>
        <WarrantySettingsForm saved={setting} canChange={me.role === "owner"} coupons={coupons.filter((c) => c.status === "active" && (!c.endsAt || new Date(c.endsAt) > new Date())).map((c) => ({ code: c.code, offer: couponOffer(c) }))} />

        <H>QR codes for the cards in your packs</H>
        <p className="mt-3 max-w-2xl text-sm text-ash">Use a different one for each place you sell, so you can see which brings the most registrations. Check that site&apos;s rules on cards in packs before you print.</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {SHOPS.filter((s) => s.value !== "other").map((s) => (
            <li key={s.value}><a href={`/api/admin/warranty/qr?from=${s.value}`} className="btn btn-outline btn-sm" download>{s.value === "riderzpro" ? "Riderzpro" : s.label}</a></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
