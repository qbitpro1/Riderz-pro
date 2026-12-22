import type { Metadata } from "next";
import Link from "next/link";
import { AppHomeEditor } from "@/components/admin/app-home/AppHomeEditor";
import { adminPage } from "@/lib/server/admin-auth";
import { appHomeSetting } from "@/lib/server/site-settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "App home", robots: { index: false, follow: false, nocache: true } };

export default async function AdminAppHomePage() {
  await adminPage("catalog", "/admin/app-home");
  const { sections, notice, updatedAt, updatedBy } = await appHomeSetting();
  return (
    <section className="section pt-24 md:pt-32">
      <div className="shell">
        <Link href="/admin" className="text-xs text-ash underline underline-offset-4 hover:text-accent">Admin</Link>
        <p className="eyebrow mb-3 mt-4">Internal · not indexed</p>
        <h1 className="display-2">APP HOME</h1>
        <p className="mt-3 max-w-2xl text-sm text-ash">
          What shoppers see on the home screen of the Riderzpro app, from top to bottom. Phones pick up a change within about a minute,
          without an app update. A section with nothing in it is left out.
        </p>
        <AppHomeEditor sections={sections} notice={notice} />
        {updatedAt && (
          <p className="mt-4 text-xs text-dim">
            Last changed {new Date(updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
            {updatedBy ? ` by ${updatedBy}` : ""}.
          </p>
        )}
      </div>
    </section>
  );
}
