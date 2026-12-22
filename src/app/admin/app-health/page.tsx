import type { Metadata } from "next";
import Link from "next/link";
import type { UsageEvent } from "@contract";
import { adminPage } from "@/lib/server/admin-auth";
import { appHealth } from "@/lib/server/app/health";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "App health", robots: { index: false, follow: false, nocache: true } };

const NAMES: Record<UsageEvent, string> = {
  open: "App opened",
  product: "Products looked at",
  search: "Searches",
  add: "Added to cart",
  checkout: "Checkout opened",
  order: "Orders placed",
  payment_failed: "Payments not finished",
};
const n = (v: number) => v.toLocaleString("en-IN");
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default async function AdminAppHealthPage() {
  await adminPage("reports", "/admin/app-health");
  const { usage, crashes, phones } = await appHealth();
  return (
    <section className="section pt-24 md:pt-32">
      <div className="shell">
        <Link href="/admin" className="text-xs text-ash underline underline-offset-4 hover:text-accent">Admin</Link>
        <p className="eyebrow mb-3 mt-4">Internal · not indexed</p>
        <h1 className="display-2">APP HEALTH</h1>
        <p className="mt-3 max-w-2xl text-sm text-ash">
          How the Riderzpro app is used and what goes wrong in it. These are plain counts: the app doesn&apos;t say who did what.
          {" "}{phones === 1 ? "1 phone gets" : `${n(phones)} phones get`} order updates.
        </p>

        <div className="mt-8 max-w-2xl overflow-x-auto">
          <table className="w-full text-sm tnum">
            <thead>
              <tr className="text-left text-xs text-ash">
                <th className="py-2 font-semibold" scope="col">What</th>
                <th className="py-2 text-right font-semibold" scope="col">Today</th>
                <th className="py-2 text-right font-semibold" scope="col">7 days</th>
                <th className="py-2 text-right font-semibold" scope="col">30 days</th>
              </tr>
            </thead>
            <tbody>
              {usage.map((u) => (
                <tr key={u.event} className="border-t border-tint/8">
                  <th className="py-2 text-left font-normal" scope="row">{NAMES[u.event]}</th>
                  <td className="py-2 text-right">{n(u.today)}</td>
                  <td className="py-2 text-right">{n(u.week)}</td>
                  <td className="py-2 text-right">{n(u.month)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 className="mt-10 font-display text-sm font-extrabold uppercase tracking-[0.08em] text-ash">Crashes, latest first</h2>
        {crashes.length === 0 ? (
          <p className="mt-3 text-sm text-ash">None in the last 90 days.</p>
        ) : (
          <ul className="mt-4 grid max-w-3xl gap-3">
            {crashes.map((c, i) => (
              <li key={i} className="card p-4">
                <p className="break-words text-sm font-semibold">{c.message}</p>
                <p className="mt-1 text-xs text-ash">
                  {c.count === 1 ? "Once" : `${n(c.count)} times`} · {c.platform} {c.version}
                  {c.screen ? ` · ${c.screen}` : ""} · last {when(c.lastAt)}
                </p>
                {c.stack && (
                  <details className="mt-2 text-xs text-ash">
                    <summary className="cursor-pointer">Where it happened</summary>
                    <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-words">{c.stack}</pre>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
