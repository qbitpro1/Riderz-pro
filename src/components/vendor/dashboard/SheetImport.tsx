"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Download, FileSpreadsheet, FolderOpen, Upload } from "lucide-react";
import { ApiFailure, api, uploadFile } from "@/lib/vendor/client";
import { unzip } from "@/lib/vendor/unzip";
import { fitPhoto } from "@/lib/vendor/fit-photo";
import { ALL_MODELS } from "@/lib/data/vehicles";
import { DEPARTMENTS } from "@/lib/data/taxonomy";
import {
  MAX_IMAGES_PER_PRODUCT,
  LINK_CHUNK,
  SHEET_CHUNK,
  SHEET_COLUMNS,
  SHEET_MAX_ROWS,
  draftReason,
  importContent,
  mapSheet,
  photosFor,
  placement,
  templateCsv,
  type MappedSheet,
  type SheetProduct,
} from "@/lib/vendor/catalogue-import";
import { Pill, failureMessage, useFlash } from "./ui";

/**
 * Excel / CSV upload: the seller downloads the template, fills one row per product, picks the sheet
 * and (optionally) a folder of photos, checks the preview of every row and adds them. Nothing is
 * saved before "Add products"; rows already added are skipped if it is pressed again.
 */

type Photo = { path: string; file: File; url: string };
type Outcome = { state: "saving" | "submitted" | "draft" | "failed"; productId?: string; message?: string };
type Result = { index: number; outcome: "submitted" | "draft" | "failed"; productId?: string; message?: string };

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const carName = (slug: string) => {
  const m = ALL_MODELS.find((x) => x.slug === slug);
  return m ? `${m.brand} ${m.name}` : slug;
};
function shelf(p: SheetProduct): string {
  if (!p.item) return "";
  const { department, groupSlug } = placement(p.item);
  const d = DEPARTMENTS.find((x) => x.slug === department);
  return `${d?.name ?? department} › ${d?.groups.find((g) => g.slug === groupSlug)?.name ?? groupSlug}`;
}

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([templateCsv()], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "riderzpro-products-template.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SheetImport({ readOnly, offlineOnly, storeName }: { readOnly: boolean; offlineOnly: boolean; storeName: string | null }) {
  const [sheetName, setSheetName] = useState<string | null>(null);
  const [mapped, setMapped] = useState<MappedSheet | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [submit, setSubmit] = useState(!offlineOnly);
  const [reading, setReading] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Map<number, Outcome>>(new Map());
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const sheetInput = useRef<HTMLInputElement>(null);
  const { show, node } = useFlash();
  const busy = reading || running !== null;

  // Preview links for the chosen photos, let go when the folder changes or the page closes.
  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), [photos]);

  async function pickSheet(file: File | undefined) {
    if (!file) return;
    setProblem(null);
    setReading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await api<{ headers: string[]; rows: Record<string, string>[]; existingSkus: string[] }>("/api/vendor/products/import/sheet", { form });
      const m = mapSheet(res.headers, res.rows, res.existingSkus);
      setSheetName(file.name);
      setMapped(m);
      setOutcomes(new Map());
      if (m.problem) setProblem(m.problem);
    } catch (err) {
      setProblem(failureMessage(err));
    } finally {
      setReading(false);
    }
  }

  async function pickZip(file: File | undefined) {
    if (!file) return;
    setProblem(null);
    setReading(true);
    try {
      const entries = await unzip(file, (path) => /\.(jpe?g|png|webp)$/i.test(path));
      if (!entries.length) {
        setProblem("No JPG, PNG or WebP photos were found in that zip.");
        return;
      }
      setPhotos(
        entries.map(({ path, data }) => {
          const name = path.split("/").pop() ?? path;
          const type = /\.png$/i.test(name) ? "image/png" : /\.webp$/i.test(name) ? "image/webp" : "image/jpeg";
          const f = new File([data], name, { type });
          return { path, file: f, url: URL.createObjectURL(f) };
        }),
      );
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "That zip could not be read.");
    } finally {
      setReading(false);
    }
  }

  function pickPhotos(list: FileList | null) {
    if (!list?.length) return;
    setPhotos(
      [...list]
        .filter((f) => /\.(jpe?g|png|webp)$/i.test(f.name))
        .map((file) => ({ path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name, file, url: URL.createObjectURL(file) })),
    );
  }

  /** Each row with its photos and what will happen to it. */
  const rows = useMemo(
    () =>
      (mapped?.products ?? []).map((p) => {
        const links = (p.product.images as string[] | undefined) ?? [];
        const { photos: pics, missing } = photosFor(p, photos);
        const warnings = [...p.warnings, ...missing.map((n) => `Photo "${n}" is not in the chosen folder.`)];
        if (p.item && p.item.stock === 0) warnings.push("Stock is 0: it is not on your shop screen until you add stock.");
        const count = Math.min(MAX_IMAGES_PER_PRODUCT, links.length + pics.length);
        const placeholders = Array.from({ length: count }, (_, i) => `fil_preview${String(i).padStart(6, "0")}`);
        const draft = p.item && submit && !offlineOnly ? draftReason(importContent(p.item, storeName, placeholders)) : null;
        return { p, links, pics, warnings, draft };
      }),
    [mapped, photos, submit, offlineOnly, storeName],
  );

  const pending = rows.filter((r) => r.p.item && !["submitted", "draft"].includes(outcomes.get(r.p.line)?.state ?? ""));
  const counts = {
    ready: rows.filter((r) => r.p.item && !r.draft).length,
    drafts: rows.filter((r) => r.p.item && r.draft).length,
    errors: rows.filter((r) => !r.p.item).length,
    photos: new Set(rows.flatMap((r) => r.pics)).size,
  };
  const shown = onlyProblems ? rows.filter((r) => !r.p.item || r.draft || r.warnings.length || outcomes.get(r.p.line)?.state === "failed") : rows;

  async function addProducts() {
    setProblem(null);
    const todo = pending;
    if (!todo.length) return;
    const mark = (line: number, o: Outcome) => setOutcomes((m) => new Map(m).set(line, o));
    todo.forEach((r) => mark(r.p.line, { state: "saving" }));

    // 1. Photos from the folder, each uploaded once even when rows share it, four at a time.
    const ids = new Map<Photo, Promise<string>>();
    const need = [...new Set(todo.flatMap((r) => r.pics))];
    let done = 0;
    let next = 0;
    const failedPhotos = new Map<Photo, string>();
    setRunning(`Uploading photos 0 of ${need.length}…`);
    const worker = async () => {
      while (next < need.length) {
        const pic = need[next++];
        // Phone photos of several MB are made smaller first, as in the product form.
        const id = fitPhoto(pic.file).then(async (file) => {
          if (!file) throw new Error("this photo couldn't be read");
          return (await uploadFile("product_image", file)).id;
        });
        ids.set(pic, id);
        try {
          await id;
        } catch (err) {
          failedPhotos.set(pic, err instanceof ApiFailure ? err.message : err instanceof Error ? err.message : failureMessage(err));
        }
        done++;
        setRunning(`Uploading photos ${done} of ${need.length}…`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, need.length) }, worker));

    // 2. The products, in parts.
    let added = 0;
    let failed = 0;
    const size = todo.some((r) => r.links.length) ? LINK_CHUNK : SHEET_CHUNK;
    for (let i = 0; i < todo.length; i += size) {
      const part = todo.slice(i, i + size);
      setRunning(`Adding products ${i + 1}–${i + part.length} of ${todo.length}…`);
      const notes = new Map<number, string[]>();
      const products = await Promise.all(
        part.map(async (r) => {
          const stored: string[] = [];
          for (const pic of r.pics) {
            if (failedPhotos.has(pic)) notes.set(r.p.line, [...(notes.get(r.p.line) ?? []), `photo ${pic.path}: ${failedPhotos.get(pic)}`]);
            else stored.push(await ids.get(pic)!);
          }
          return { ...r.p.product, images: [...r.links, ...stored].slice(0, MAX_IMAGES_PER_PRODUCT) };
        }),
      );
      try {
        const res = await api<{ results: Result[] }>("/api/vendor/products/import", { method: "POST", body: { products, submit } });
        for (const x of res.results) {
          const line = part[x.index].p.line;
          const message = [...(notes.get(line) ?? []), ...(x.message ? [x.message] : [])].join("; ") || undefined;
          mark(line, { state: x.outcome, productId: x.productId, message });
          if (x.outcome === "failed") failed++;
          else added++;
        }
      } catch (err) {
        const message = failureMessage(err);
        part.forEach((r) => mark(r.p.line, { state: "failed", message }));
        failed += part.length;
        setProblem(`Stopped at row ${part[0].p.line}: ${message} Rows already added are kept; press Add again to carry on.`);
        break;
      }
    }
    setRunning(null);
    show(failed ? "error" : "ok", `${added} product${added === 1 ? "" : "s"} added${failed ? `, ${failed} not added` : ""}.`);
  }

  return (
    <div className="space-y-6">
      {node}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card space-y-3 p-5">
          <p className="eyebrow">1 · Template</p>
          <p className="text-sm text-ash">
            One row per product. Open it in Excel or Google Sheets, fill it in and save as .xlsx or .csv. Up to {SHEET_MAX_ROWS} products per
            sheet.
          </p>
          <button type="button" className="btn btn-outline btn-sm" onClick={downloadTemplate}>
            <Download size={15} aria-hidden /> Download template
          </button>
        </section>

        <section className="card space-y-3 p-5">
          <p className="eyebrow">2 · Your sheet</p>
          <p className="text-sm text-ash">Columns are matched by name, so your own sheet works if its headers are close (&quot;Selling price&quot;, &quot;Qty&quot;).</p>
          <input
            ref={sheetInput}
            type="file"
            accept=".xlsx,.csv,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            aria-label="Product sheet"
            onChange={(e) => {
              void pickSheet(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-outline btn-sm" disabled={readOnly || busy} onClick={() => sheetInput.current?.click()}>
              <FileSpreadsheet size={15} aria-hidden /> {reading ? "Reading…" : sheetName ? "Choose another sheet" : "Choose sheet"}
            </button>
            {sheetName && <span className="text-xs text-ash">{sheetName}</span>}
          </div>
        </section>

        <section className="card space-y-3 p-5">
          <p className="eyebrow">3 · Photos folder or zip (optional)</p>
          <p className="text-sm text-ash">
            Name the photos in the Photos column, or put each product&apos;s photos in a folder named after its SKU (SC-01/1.jpg) or name them
            after it (SC-01.jpg, SC-01-2.jpg). Photo links in the sheet work too.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <label className={`btn btn-outline btn-sm ${readOnly || busy ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
              <FolderOpen size={15} aria-hidden /> Choose folder
              <input
                type="file"
                multiple
                className="sr-only"
                aria-label="Photos folder"
                disabled={readOnly || busy}
                {...{ webkitdirectory: "", directory: "" }}
                onChange={(e) => {
                  pickPhotos(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
            <label className={`text-xs text-accent underline underline-offset-4 ${readOnly || busy ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
              or choose photos
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label="Photos"
                disabled={readOnly || busy}
                onChange={(e) => {
                  pickPhotos(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
            <label className={`text-xs text-accent underline underline-offset-4 ${readOnly || busy ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
              or choose a zip
              <input
                type="file"
                accept=".zip,application/zip"
                className="sr-only"
                aria-label="Photos zip"
                disabled={readOnly || busy}
                onChange={(e) => {
                  void pickZip(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {photos.length > 0 && <span className="text-xs text-ash">{photos.length} photos</span>}
          </div>
        </section>
      </div>

      {problem && (
        <p role="alert" className="rounded-[2px] border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {problem}
        </p>
      )}

      {rows.length > 0 && (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-tint/10 p-4 text-sm">
            <p className="font-display text-base font-bold text-chalk">Preview</p>
            <Pill tone="ok">
              {counts.ready} {offlineOnly ? "ready" : submit ? "ready for review" : "ready"}
            </Pill>
            {counts.drafts > 0 && <Pill tone="warn">{counts.drafts} will be drafts</Pill>}
            {counts.errors > 0 && <Pill tone="bad">{counts.errors} to fix</Pill>}
            <span className="text-xs text-ash">{counts.photos} photos matched</span>
            <label className="ml-auto flex items-center gap-2 text-xs text-ash">
              <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} /> Only rows with notes
            </label>
          </div>
          {mapped && mapped.ignored.length > 0 && (
            <p className="border-b border-tint/10 px-4 py-2 text-xs text-dim">Columns not used: {mapped.ignored.join(", ")}</p>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="text-left text-xs text-dim">
                  <th className="px-4 py-2 font-normal">Row</th>
                  <th className="px-2 py-2 font-normal">Product</th>
                  <th className="px-2 py-2 font-normal">Price</th>
                  <th className="px-2 py-2 font-normal">Stock</th>
                  <th className="px-2 py-2 font-normal">Option</th>
                  <th className="px-2 py-2 font-normal">Photos</th>
                  <th className="px-4 py-2 font-normal">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-tint/8">
                {shown.map(({ p, links, pics, warnings, draft }) => {
                  const out = outcomes.get(p.line);
                  const item = p.item;
                  return (
                    <tr key={p.line} className="align-top" data-row={p.line}>
                      <td className="px-4 py-3 text-dim tnum">{p.line}</td>
                      <td className="px-2 py-3">
                        <p className="font-semibold text-chalk">{String(p.product.title ?? "(no title)")}</p>
                        <p className="font-mono text-xs text-dim">{item?.sku || (item ? "SKU made from the title" : String(p.product.sku ?? ""))}</p>
                        {item && <p className="text-xs text-ash">{shelf(p)}</p>}
                        {p.errors.map((e) => (
                          <p key={e} className="mt-1 text-xs text-danger">
                            {e}
                          </p>
                        ))}
                        {warnings.map((w) => (
                          <p key={w} className="mt-1 text-xs text-gold">
                            {w}
                          </p>
                        ))}
                        {out?.message && <p className="mt-1 text-xs text-ash">{out.message}</p>}
                      </td>
                      <td className="px-2 py-3 tnum">
                        {item ? (
                          <>
                            {rupees(item.price)}
                            {item.mrp && item.mrp > item.price && <span className="block text-xs text-dim line-through">{rupees(item.mrp)}</span>}
                          </>
                        ) : (
                          String(p.product.price ?? "")
                        )}
                      </td>
                      <td className="px-2 py-3 tnum">{item ? item.stock : String(p.product.stock ?? "")}</td>
                      <td className="px-2 py-3 text-xs text-ash">
                        {item?.listing ? (
                          <>
                            <span className="text-chalk">{item.listing}</span>
                            <span className="block">{[item.colour, item.size, item.car && carName(item.car)].filter(Boolean).join(" · ")}</span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-2 py-3">
                        <div className="flex items-center gap-1">
                          {/* eslint-disable-next-line @next/next/no-img-element -- local previews of the seller's own files */}
                          {pics.slice(0, 3).map((pic) => <img key={pic.path} src={pic.url} alt="" className="h-9 w-9 rounded-[2px] object-cover" />)}
                          <span className="text-xs text-ash">
                            {pics.length + links.length === 0 ? (
                              <span className="text-gold">none</span>
                            ) : (
                              [pics.length && `${pics.length} from folder`, links.length && `${links.length} link${links.length > 1 ? "s" : ""}`].filter(Boolean).join(", ")
                            )}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <RowStatus item={!!item} draft={draft} outcome={out} offlineOnly={offlineOnly} />
                        {out?.productId && (
                          <Link href={`/vendor/dashboard/products/${out.productId}`} className="mt-1 block text-xs text-accent underline underline-offset-4">
                            Open
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-tint/10 p-4">
            <label className="flex max-w-xl items-start gap-2.5 text-sm text-ash" hidden={offlineOnly}>
              <input type="checkbox" className="mt-1" checked={submit} onChange={(e) => setSubmit(e.target.checked)} disabled={readOnly || busy} />
              <span>Send complete products for review now. Untick to save everything as drafts.</span>
            </label>
            <button type="button" className="btn btn-primary ml-auto" disabled={readOnly || busy || pending.length === 0} onClick={addProducts}>
              <Upload size={16} aria-hidden /> {running ?? `Add ${pending.length} product${pending.length === 1 ? "" : "s"}`}
            </button>
          </div>
        </section>
      )}

      <details className="card p-5 text-sm">
        <summary className="cursor-pointer font-display text-base font-bold text-chalk">The columns</summary>
        <dl className="mt-3 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
          {SHEET_COLUMNS.map((c) => (
            <div key={c.field}>
              <dt className="font-mono text-xs text-accent">{c.header}</dt>
              <dd className="text-xs leading-relaxed text-ash">{c.hint}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-ash">
          Options: rows with the same Listing show on the website as one product with colour, size and car-model pickers, like the
          template&apos;s two seat covers. Each row is still its own product with its own SKU, price, stock and photos.
        </p>
      </details>
    </div>
  );
}

function RowStatus({ item, draft, outcome, offlineOnly }: { item: boolean; draft: string | null; outcome?: Outcome; offlineOnly: boolean }) {
  if (outcome?.state === "saving") return <Pill tone="mute">Adding…</Pill>;
  if (outcome?.state === "submitted") return <Pill tone="ok">In review</Pill>;
  if (outcome?.state === "draft") return <Pill tone={offlineOnly ? "ok" : "mute"}>{offlineOnly ? "Added" : "Draft"}</Pill>;
  if (outcome?.state === "failed") return <Pill tone="bad">Not added</Pill>;
  if (!item) return <Pill tone="bad">Fix in sheet</Pill>;
  if (draft)
    return (
      <span title={draft}>
        <Pill tone="warn">Draft</Pill>
        <span className="mt-1 block max-w-[220px] text-xs text-ash">{draft}</span>
      </span>
    );
  return <Pill tone="ok">Ready</Pill>;
}
