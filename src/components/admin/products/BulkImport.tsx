"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { api, ApiFailure } from "@/lib/vendor/client";
import { rupees } from "@/lib/format";
import { photosFor, type ImportRow } from "@/lib/catalog/listing-import";
import { productHref } from "@/lib/store/types";

type Row = ImportRow & { existing: string | null };
type Picked = { path: string; file: File };
type Outcome = { state: "waiting" | "working" | "done" | "failed" | "skipped"; message?: string; slug?: string; created?: boolean };

const TEMPLATE_HEADERS = [
  "SKU", "Brand Name", "Product Title", "Product Type", "Car Make", "Car Model", "Colour", "Selling Price (INR)", "MRP (INR)", "Stock Quantity",
  "Bullet Point 1", "Bullet Point 2", "Bullet Point 3", "Bullet Point 4", "Bullet Point 5", "Product Description",
  "Material", "Fit Type", "Antenna Status", "Warranty", "Search Keywords", "Parent SKU", "Main Image URL", "Image URL 2", "Image URL 3",
];
const TEMPLATE_ROWS = [
  ["RP-CC-CRETA-BLK", "Riderzpro", "", "Car Body Cover", "Hyundai", "Creta", "Black", "981", "1860", "25", "Water-resistant fabric", "UV protection", "Double-stitched seams", "Elastic hem for a snug fit", "With antenna pocket", "", "Polyester", "Custom fit", "With Antenna", "", "car cover, body cover", "", "", "", ""],
  ["RP-CC-SWIFT-JNG", "Riderzpro", "", "Car Body Cover", "Maruti Suzuki", "Swift", "Jungle Camo", "873", "1860", "", "", "", "", "", "", "", "", "", "", "", "", "", "https://drive.google.com/file/d/…/view", "", ""],
];

function csv(rows: string[][]): string {
  return rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n");
}

/** Up to `n` tasks at a time. */
async function pool<T>(items: T[], n: number, work: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) await work(items[next++]);
  }));
}

/**
 * Bulk import: the listing sheet the team keeps for Amazon/Flipkart (.xlsx or .csv), and optionally
 * the folder of photos (as downloaded from Google Drive and unzipped). Nothing is saved until
 * "Import": first a preview shows each row as new or an update, its photos and anything wrong.
 */
export function BulkImport({ apiBase = "/api/admin" }: { apiBase?: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sheetName, setSheetName] = useState("");
  const [files, setFiles] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<number, Outcome>>({});
  const [running, setRunning] = useState(false);
  const uploaded = useRef(new Map<string, string>());

  const colours = useMemo(() => [...new Set((rows ?? []).map((r) => r.input.variant?.colour).filter((c): c is string => !!c))], [rows]);
  const photos = useMemo(() => new Map((rows ?? []).map((r) => [r.line, photosFor(r, files, colours)])), [rows, files, colours]);

  const readSheet = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setOutcomes({});
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await api<{ rows: Row[] }>(`${apiBase}/products/import/parse`, { form });
      setRows(res.rows);
      setSheetName(file.name);
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : "The sheet could not be read.");
    } finally {
      setBusy(false);
    }
  };

  const pickFolder = (list: FileList | null) => {
    if (!list) return;
    setFiles(Array.from(list).map((file) => ({ file, path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name })));
  };

  const valid = (rows ?? []).filter((r) => r.errors.length === 0);
  const counts = {
    add: valid.filter((r) => !r.existing).length,
    update: valid.filter((r) => r.existing).length,
    bad: (rows ?? []).length - valid.length,
    noPhotos: valid.filter((r) => !r.existing && (photos.get(r.line)?.length ?? 0) === 0 && r.imageUrls.length === 0).length,
  };
  const finished = Object.values(outcomes).filter((o) => o.state === "done").length;
  const failed = Object.values(outcomes).filter((o) => o.state === "failed").length;

  const upload = async (p: Picked): Promise<string> => {
    const have = uploaded.current.get(p.path);
    if (have) return have;
    const form = new FormData();
    form.append("kind", "catalog_photo");
    form.append("file", p.file);
    const res = await api<{ file: { id: string } }>(`${apiBase}/uploads`, { form });
    // A photo shared by many rows (e.g. the colour's common photos) is uploaded once.
    uploaded.current.set(p.path, res.file.id);
    return res.file.id;
  };

  const run = async () => {
    if (!rows) return;
    setRunning(true);
    setOutcomes(Object.fromEntries(rows.map((r) => [r.line, { state: r.errors.length ? "skipped" : "waiting", message: r.errors[0] } as Outcome])));
    const set = (line: number, o: Outcome) => setOutcomes((x) => ({ ...x, [line]: o }));
    await pool(valid, 3, async (r) => {
      set(r.line, { state: "working" });
      try {
        const ids: string[] = [];
        for (const p of photos.get(r.line) ?? []) ids.push(await upload(p));
        const res = await api<{ slug: string; created: boolean; photoErrors: string[] }>(`${apiBase}/products/import/row`, {
          method: "POST",
          body: { listing: r.input, photos: ids, imageUrls: ids.length ? [] : r.imageUrls },
        });
        set(r.line, { state: "done", slug: res.slug, created: res.created, message: res.photoErrors[0] });
      } catch (e) {
        set(r.line, { state: "failed", message: e instanceof ApiFailure ? (Object.values(e.fields)[0] ?? e.message) : "Failed." });
      }
    });
    setRunning(false);
  };

  const template = () => {
    const blob = new Blob([csv([TEMPLATE_HEADERS, ...TEMPLATE_ROWS])], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "riderzpro-listing-template.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="mt-8 space-y-6">
      <ol className="grid gap-4 md:grid-cols-2">
        <li className="card p-5">
          <p className="eyebrow">1 · Listing sheet</p>
          <p className="mt-2 text-sm text-ash">
            Your Amazon/Flipkart sheet as .xlsx or .csv (Google Sheets: File → Download). One row per SKU: car make, car model, colour,
            price, MRP, stock, bullet points, description. A Brand Name column is for other makers&apos; products; without one they are Riderzpro&apos;s. Column names are matched loosely.
          </p>
          <label className={`btn btn-primary btn-sm mt-4 ${busy ? "opacity-60" : ""}`}>
            {busy ? "Reading…" : rows ? "Choose another sheet" : "Choose sheet"}
            <input type="file" accept=".xlsx,.csv,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" disabled={busy || running} onChange={(e) => { void readSheet(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          <button type="button" className="ml-3 text-xs text-accent underline underline-offset-4" onClick={template}>Download a template</button>
          {sheetName && <p className="mt-2 text-xs text-dim">{sheetName}: {rows?.length ?? 0} rows</p>}
        </li>
        <li className="card p-5">
          <p className="eyebrow">2 · Photos folder (optional)</p>
          <p className="mt-2 text-sm text-ash">
            The photos folder from Google Drive (download it, then unzip). Photos are matched to rows by a folder named after the SKU or the
            car (&quot;Hyundai Creta&quot;), inside its colour folder (&quot;Black Cover/Hyundai Creta/1.png&quot;). Photos lying directly in a
            colour folder go on every car of that colour. The same photos for every car: a folder named after the listing or its Parent SKU. Or put photo links in the sheet (Image URL columns).
          </p>
          <label className="btn btn-outline btn-sm mt-4">
            Choose folder
            <input type="file" multiple className="sr-only" disabled={running} {...{ webkitdirectory: "", directory: "" }} onChange={(e) => pickFolder(e.target.files)} />
          </label>
          {files.length > 0 && <p className="mt-2 text-xs text-dim">{files.length} files picked</p>}
        </li>
      </ol>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {rows && (
        <>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <span><b className="tnum">{counts.add}</b> new</span>
            <span><b className="tnum">{counts.update}</b> updates (same SKU)</span>
            {counts.bad > 0 && <span className="text-danger"><b className="tnum">{counts.bad}</b> with errors (skipped)</span>}
            {counts.noPhotos > 0 && <span className="text-gold"><b className="tnum">{counts.noPhotos}</b> new without photos</span>}
            <button type="button" className="btn btn-primary btn-sm" disabled={running || valid.length === 0} onClick={() => void run()}>
              {running ? `Importing… ${finished}/${valid.length}` : `Import ${valid.length} products`}
            </button>
            {!running && finished > 0 && (
              <span className="text-accent">
                Done: {finished} saved{failed ? `, ${failed} failed` : ""}. <Link href={apiBase === "/api/admin" ? "/admin/products" : "/vendor/dashboard/products"} className="underline underline-offset-4">See products</Link>
              </span>
            )}
          </div>

          <div className="card overflow-x-auto p-0">
            <table className="w-full min-w-[60rem] text-left text-xs">
              <thead className="border-b border-tint/10 text-[11px] uppercase tracking-[0.08em] text-dim">
                <tr>
                  <th className="px-3 py-2">Row</th>
                  <th className="px-2 py-2">SKU · product</th>
                  <th className="px-2 py-2">Car</th>
                  <th className="px-2 py-2">Colour</th>
                  <th className="px-2 py-2 text-right">Price</th>
                  <th className="px-2 py-2 text-right">MRP</th>
                  <th className="px-2 py-2 text-right">Stock</th>
                  <th className="px-2 py-2">Photos</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-tint/10">
                {rows.map((r) => {
                  const o = outcomes[r.line];
                  const pics = photos.get(r.line) ?? [];
                  return (
                    <tr key={r.line} className={r.errors.length ? "bg-danger/5" : ""}>
                      <td className="px-3 py-2 align-top tnum text-dim">{r.line}</td>
                      <td className="px-2 py-2 align-top">
                        <span className="font-display font-bold tracking-[0.04em]">{r.input.sku}</span>
                        <span className="block max-w-[22rem] truncate text-ash">{r.input.title}</span>
                        {r.input.brand && <span className="block text-dim">Brand: {r.input.brand}</span>}
                      </td>
                      <td className="px-2 py-2 align-top">{r.input.variant?.car ?? "—"}{r.input.fitment.length === 0 && r.input.variant?.car ? <span className="block text-[10px] text-gold">not in car list</span> : null}</td>
                      <td className="px-2 py-2 align-top">{r.input.variant?.colour ?? "—"}</td>
                      <td className="px-2 py-2 text-right align-top tnum">{r.input.price !== null ? rupees(r.input.price) : "—"}</td>
                      <td className="px-2 py-2 text-right align-top tnum">{r.input.mrp !== null ? rupees(r.input.mrp) : "—"}</td>
                      <td className="px-2 py-2 text-right align-top tnum">{r.input.stock ?? "—"}</td>
                      <td className="px-2 py-2 align-top">
                        {pics.length > 0 ? `${pics.length} from folder` : r.imageUrls.length > 0 ? `${r.imageUrls.length} link${r.imageUrls.length > 1 ? "s" : ""}` : r.existing ? "keeps current" : <span className="text-gold">none</span>}
                      </td>
                      <td className="px-3 py-2 align-top">
                        {o?.state === "done" ? (
                          <span className="text-accent">
                            {o.created ? "Added" : "Updated"} · <Link href={productHref(o.slug!)} target="_blank" className="underline underline-offset-2">view</Link>
                            {o.message && <span className="block text-gold">{o.message}</span>}
                          </span>
                        ) : o?.state === "failed" ? (
                          <span className="text-danger">{o.message}</span>
                        ) : o?.state === "working" ? (
                          <span className="text-ash">Saving…</span>
                        ) : r.errors.length ? (
                          <span className="text-danger">{r.errors.join(" ")}</span>
                        ) : (
                          <span className="text-ash">
                            {r.existing ? "Update" : "New"}
                            {r.warnings.length > 0 && <span className="block text-[11px] text-gold">{r.warnings.join(" ")}</span>}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
