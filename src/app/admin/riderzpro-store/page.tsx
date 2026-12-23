import type { Metadata } from "next";
import Link from "next/link";
import { HouseLoginForm } from "@/components/admin/house/HouseLoginForm";
import { adminPage } from "@/lib/server/admin-auth";
import { houseStatus } from "@/lib/server/house-store";
import { storeHref } from "@/lib/vendor/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Riderzpro store", robots: { index: false, follow: false, nocache: true } };

export default async function RiderzproStorePage() {
  const me = await adminPage("sellers", "/admin/riderzpro-store");
  const store = await houseStatus();
  return (
    <section className="section pt-24 md:pt-32">
      <div className="shell">
        <Link href="/admin" className="text-xs text-ash underline underline-offset-4 hover:text-accent">Admin</Link>
        <p className="eyebrow mb-3 mt-4">Internal · not indexed</p>
        <h1 className="display-2">RIDERZPRO STORE</h1>
        <p className="mt-3 max-w-2xl text-sm text-ash">
          Riderzpro sells its own products as a seller, next to the others. Whoever signs in with this login can change their prices, stock,
          details and photos in the seller panel, and confirm their orders. Changes go live at once.
        </p>
        {store && (
          <p className="mt-4 text-sm">
            <strong>{store.products.toLocaleString("en-IN")} products</strong> belong to the store ·{" "}
            <Link href={storeHref("riderzpro")} className="text-accent underline underline-offset-4">Store page</Link> ·{" "}
            <Link href="/vendor/auth" className="text-accent underline underline-offset-4">Seller sign-in</Link>
          </p>
        )}
        <HouseLoginForm now={store} canChange={me.role === "owner"} />
      </div>
    </section>
  );
}
