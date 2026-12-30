import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/admin/AutoRefresh";
import { adminPage } from "@/lib/server/admin-auth";
import { siteHealth, siteVisits, VISIT_DAYS, type State, type VisitCounts } from "@/lib/server/site-visits";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Website health and visitors", robots: { index: false, follow: false, nocache: true } };

const n = (v: number) => v.toLocaleString("en-IN");
const IST = "Asia/Kolkata";
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: IST });
const dayName = (day: string) => new Date(`${day}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: IST });
const DEVICES = { phone: "Phone", tablet: "Tablet", computer: "Computer" };

const STATES: Record<State, { word: string; className: string }> = {
  good: { word: "Good", className: "text-cl-fit" },
  watch: { word: "Keep an eye on it", className: "text-gold" },
  bad: { word: "Needs fixing", className: "text-danger" },
};

const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-10 font-display text-sm font-extrabold uppercase tracking-[0.08em] text-ash">{children}</h2>;

/** A list of names with their numbers, each with a bar as long as its share of the biggest. */
function Bars({ rows, unit, empty }: { rows: { name: string; value: number }[]; unit: string; empty: string }) {
  if (rows.length === 0) return <p className="mt-3 text-sm text-ash">{empty}</p>;
  const most = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="mt-3 space-y-2.5 text-sm">
      {rows.map((r) => (
        <li key={r.name}>
          <p className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate">{r.name}</span>
            <span className="shrink-0 tnum">
              {n(r.value)} <span className="sr-only">{unit}</span>
            </span>
          </p>
          <span aria-hidden className="mt-1 block h-1.5 bg-tint/8">
            <span className="block h-full bg-accent" style={{ width: `${Math.max(r.value > 0 ? 1 : 0, (r.value / most) * 100)}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function AdminWebsitePage() {
  await adminPage("reports", "/admin/website");
  const health = await siteHealth();
  const visits = await siteVisits();
  // The days before counting began are unknown, not zero.
  const since = visits.since && new Date(visits.since).toLocaleDateString("en-CA", { timeZone: IST });
  const worst: State = health.checks.some((c) => c.state === "bad") ? "bad" : health.checks.some((c) => c.state === "watch") ? "watch" : "good";
  const periods: [string, VisitCounts][] = [
    ["Today", visits.today],
    ["Yesterday", visits.yesterday],
    ["Last 7 days", visits.week],
    ["Last 30 days", visits.month],
  ];
  return (
    <section className="section pt-24 md:pt-32">
      <AutoRefresh seconds={60} />
      <div className="shell">
        <Link href="/admin" className="text-xs text-ash underline underline-offset-4 hover:text-accent">Admin</Link>
        <p className="eyebrow mb-3 mt-4">Internal · not indexed</p>
        <h1 className="display-2">WEBSITE HEALTH &amp; VISITORS</h1>
        <p className="mt-3 text-base font-semibold">
          <span className={STATES[worst].className}>{worst === "good" ? "Everything is working." : worst === "watch" ? "Working, with something to keep an eye on." : "Something needs fixing."}</span>{" "}
          {visits.now === 1 ? "1 person is" : `${n(visits.now)} people are`} on the website now.
        </p>

        <H>Visitors</H>
        <div className="mt-3 max-w-3xl overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm tnum">
            <thead>
              <tr className="text-left text-xs text-ash">
                <th className="py-2 font-semibold" scope="col">When</th>
                {["Visitors", "Pages opened", "New accounts", "Orders"].map((h) => (
                  <th key={h} className="py-2 text-right font-semibold" scope="col">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {periods.map(([name, c]) => (
                <tr key={name} className="border-t border-tint/8">
                  <th className="py-2.5 text-left font-normal" scope="row">{name}</th>
                  <td className="py-2.5 text-right text-base font-bold">{n(c.visitors)}</td>
                  <td className="py-2.5 text-right">{n(c.views)}</td>
                  <td className="py-2.5 text-right">{n(c.accounts)}</td>
                  <td className="py-2.5 text-right">{n(c.orders)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-2xl text-xs leading-relaxed text-ash">
          {visits.since ? `Counted since ${when(visits.since)}. ` : "Counting starts with the next visitor. "}
          Someone who comes back on another day counts again. Search engines, bots and anyone signed in to this admin panel are left out. Visits are kept for {VISIT_DAYS} days.
        </p>

        <div className="grid gap-x-12 lg:grid-cols-2">
          <div>
            <H>Visitors by day</H>
            <Bars rows={visits.days.filter((d) => since && d.day >= since).map((d) => ({ name: dayName(d.day), value: d.visitors }))} unit="visitors" empty="No visitors yet." />
          </div>
          <div>
            <H>Most opened pages, 30 days</H>
            <Bars rows={visits.pages.map((p) => ({ name: p.path === "/" ? "Home page" : p.path, value: p.views }))} unit="times opened" empty="No visitors yet." />
          </div>
          <div>
            <H>Where visitors come from, 30 days</H>
            <Bars rows={visits.sources.map((s) => ({ name: s.source, value: s.visitors }))} unit="visitors" empty="No visitors yet." />
            {visits.sources.some((s) => s.source === "Direct") && <p className="mt-2 text-xs text-ash">Direct: typed the address, or opened a link from an app that doesn&apos;t say which.</p>}
          </div>
          <div>
            <H>What they use, 30 days</H>
            <Bars rows={visits.devices.map((d) => ({ name: DEVICES[d.device], value: d.visitors }))} unit="visitors" empty="No visitors yet." />
          </div>
        </div>

        <H>Website health</H>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {health.checks.map((c) => (
            <li key={c.name} className="card p-4">
              <p className="flex items-center justify-between gap-2 text-xs text-ash">
                {c.name}
                <span className={`font-semibold ${STATES[c.state].className}`}>{STATES[c.state].word}</span>
              </p>
              <p className="mt-1 font-display text-lg font-extrabold">{c.value}</p>
              {c.note && <p className="mt-0.5 text-xs text-ash">{c.note}</p>}
            </li>
          ))}
        </ul>

        <H>Services</H>
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">
          {health.services.map((s) => (
            <li key={s.name} className="rounded-sm border border-tint/12 px-3 py-2">
              {s.name}: <span className={`font-semibold ${s.on ? "text-cl-fit" : "text-ash"}`}>{s.on ? "on" : "not set up"}</span>
            </li>
          ))}
        </ul>

        <H>Errors, latest first</H>
        {health.errors.length === 0 ? (
          <p className="mt-3 text-sm text-ash">None recorded.</p>
        ) : (
          <ul className="mt-4 grid max-w-3xl gap-3">
            {health.errors.map((e, i) => (
              <li key={i} className="card p-4">
                <p className="break-words text-sm font-semibold">{e.message}</p>
                <p className="mt-1 break-words text-xs text-ash">
                  {e.count === 1 ? "Once" : `${n(e.count)} times`} · {e.place} · last {when(e.lastAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
