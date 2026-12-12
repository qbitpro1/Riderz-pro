import type { Metadata } from "next";
import Link from "next/link";
import { adminPage } from "@/lib/server/admin-auth";
import { BulkImport } from "@/components/admin/products/BulkImport";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bulk import", robots: { index: false, follow: false, nocache: true } };

export default async function BulkImportPage() {
  await adminPage("catalog", "/admin/products/import");
  return (
    <section className="section pt-24 md:pt-32">
      <div className="shell">
        <Link href="/admin/products" className="text-xs text-ash underline underline-offset-4 hover:text-accent">Products</Link>
        <p className="eyebrow mb-3 mt-4">Internal · not indexed</p>
        <h1 className="display-2">BULK IMPORT</h1>
        <p className="mt-3 max-w-3xl text-sm text-ash">
          Upload the listing sheet you keep for Amazon and Flipkart, and the photos folder, to add or update many products at once. Each row is
          one product (one SKU). Rows of the same product type, like every &quot;Car Body Cover&quot;, show on the site as one listing with a
          car-model grid and colour buttons. A SKU already in the catalogue is updated, so uploading the sheet again is also how to change
          prices and stock in bulk.
        </p>
        <BulkImport />
      </div>
    </section>
  );
}
