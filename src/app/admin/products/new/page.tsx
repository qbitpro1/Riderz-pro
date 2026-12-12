import type { Metadata } from "next";
import Link from "next/link";
import { adminPage } from "@/lib/server/admin-auth";
import { listFamilies } from "@/lib/server/catalog";
import { AddProductForm } from "@/components/admin/products/AddProductForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add product", robots: { index: false, follow: false, nocache: true } };

export default async function AddProductPage() {
  await adminPage("catalog", "/admin/products/new");
  const families = await listFamilies();
  return (
    <section className="section pt-24 md:pt-32">
      <div className="shell max-w-4xl">
        <Link href="/admin/products" className="text-xs text-ash underline underline-offset-4 hover:text-accent">Products</Link>
        <p className="eyebrow mb-3 mt-4">Internal · not indexed</p>
        <h1 className="display-2">ADD PRODUCT</h1>
        <p className="mt-3 max-w-3xl text-sm text-ash">
          Adds a product to Riderzpro&apos;s own range. It is live on the site as soon as you save. A SKU that is already in the catalogue
          updates that product instead. For many products at once, use{" "}
          <Link href="/admin/products/import" className="text-accent underline underline-offset-4">Bulk import</Link>.
        </p>
        <AddProductForm families={families} />
      </div>
    </section>
  );
}
