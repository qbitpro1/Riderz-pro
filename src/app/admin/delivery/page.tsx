import type { Metadata } from "next";
import Link from "next/link";
import { DeliveryEditor } from "@/components/admin/delivery/DeliveryEditor";
import { adminPage } from "@/lib/server/admin-auth";
import { deliverySetting } from "@/lib/server/site-settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Delivery charge", robots: { index: false, follow: false, nocache: true } };

export default async function AdminDeliveryPage() {
  const me = await adminPage("coupons", "/admin/delivery");
  const { rule, updatedAt, updatedBy } = await deliverySetting();
  return (
    <section className="section pt-24 md:pt-32">
      <div className="shell">
        <Link href="/admin" className="text-xs text-ash underline underline-offset-4 hover:text-accent">Admin</Link>
        <p className="eyebrow mb-3 mt-4">Internal · not indexed</p>
        <h1 className="display-2">DELIVERY CHARGE</h1>
        <p className="mt-3 max-w-2xl text-sm text-ash">
          What customers pay for delivery, on the website and in the app. A change applies to new orders at once; orders already placed keep the charge they had.
        </p>
        <DeliveryEditor saved={rule} canChange={me.role === "owner"} />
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
