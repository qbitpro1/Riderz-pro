"use client";

import { useGst } from "@/components/tax/GstContext";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ALL_MODELS } from "@/lib/data/vehicles";
import { DEPARTMENTS, type DepartmentSlug } from "@/lib/data/taxonomy";
import { MEDIA } from "@/lib/media";
import { productHref, type ProductImage } from "@/lib/store/types";
import { api, ApiFailure } from "@/lib/vendor/client";
import type { HouseProductFull } from "@/lib/server/house-store";

const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(/[₹,\s]/g, "")));
const str = (n: number | null) => (n === null ? "" : String(n));
const lines = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean);
type Photo = { key: string; send: number | string; src: string };
const srcOf = (i: ProductImage) => (i.kind === "media" ? (MEDIA[i.key]?.src ?? "") : i.src);
const start = (p: HouseProductFull) => ({
  title: p.title, code: p.code ?? "", department: p.department, group: p.group, price: str(p.price), mrp: str(p.mrp), stock: str(p.stock),
  status: p.status, sale: p.sale, summary: p.summary, highlights: p.highlights.join("\n"), specs: p.specs.map((s) => `${s.label}: ${s.value}`).join("\n"),
  fitment: p.fitment, warranty: p.warranty, delivery: p.delivery, madeToOrder: p.madeToOrder, installMode: p.install.mode, installPrice: str(p.install.price), options: p.options,
  photos: p.photos.map((i, n): Photo => ({ key: `${n}-${srcOf(i)}`, send: n, src: srcOf(i) })),
});

const SALE = [
  { id: "on", label: "Sell it now", text: "Customers can order it, once it has a price and stock." },
  { id: "off", label: "Coming soon", text: "Customers see it but can't order it yet." },
] as const;

const INSTALL = [
  { id: "offered", label: "Installation on", text: "The customer picks self installation, or installation for your price." },
  { id: "self", label: "Self installation", text: "Installation off. The customer fits it." },
  { id: "none", label: "No installation required", text: "For things like body covers." },
] as const;

/** Everything about one of Riderzpro's own products. Saving changes the shop at once. */
export function HouseProductForm({ product }: { product: HouseProductFull }) {
  const gst = useGst();
  const router = useRouter();
  const [p, setP] = useState(product);
  const [v, setV] = useState(() => start(product));
  const [car, setCar] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => {
    setV((x) => ({ ...x, [k]: value }));
    setMessage(null);
  };
  const dept = DEPARTMENTS.find((d) => d.slug === v.department)!;
  const found = car.trim().length < 2 ? [] : ALL_MODELS.filter((m) => `${m.brand} ${m.name}`.toLowerCase().includes(car.trim().toLowerCase()) && !v.fitment.includes(m.slug)).slice(0, 8);
  const carName = (slug: string) => { const m = ALL_MODELS.find((x) => x.slug === slug); return m ? `${m.brand} ${m.name}` : slug === "universal" ? "Universal (any car)" : slug; };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const added: Photo[] = [];
      for (const f of Array.from(files)) {
        const form = new FormData();
        form.append("file", f);
        const r = await api<{ file: { id: string; url: string } }>("/api/vendor/house/uploads", { form });
        added.push({ key: r.file.id, send: r.file.id, src: r.file.url });
      }
      setV((x) => ({ ...x, photos: [...x.photos, ...added] }));
    } catch (e) {
      setErrors((x) => ({ ...x, photos: e instanceof ApiFailure ? e.message : "Upload failed." }));
    } finally {
      setUploading(false);
    }
  };
  const movePhoto = (i: number, to: number) => {
    const next = [...v.photos];
    next.splice(to, 0, ...next.splice(i, 1));
    set("photos", next);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const specs = lines(v.specs).map((l) => { const i = l.indexOf(":"); return i < 1 ? null : { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() }; });
    if (specs.some((s) => !s || !s.value)) return setErrors({ specs: "Write each line as “Material: Cotton”" });
    const was = start(p);
    // Only what was changed is sent, so two people editing different things don't undo each other.
    const all: Record<string, [unknown, unknown, unknown]> = {
      title: [v.title, was.title, v.title.trim()], code: [v.code, was.code, v.code.trim() || null], department: [v.department, was.department, v.department], group: [v.group, was.group, v.group],
      price: [v.price, was.price, num(v.price)], mrp: [v.mrp, was.mrp, num(v.mrp)], stock: [v.stock, was.stock, num(v.stock)], status: [v.status, was.status, v.status], sale: [v.sale, was.sale, v.sale],
      summary: [v.summary, was.summary, v.summary.trim()], highlights: [v.highlights, was.highlights, lines(v.highlights)], specs: [v.specs, was.specs, specs],
      fitment: [v.fitment, was.fitment, v.fitment], warranty: [v.warranty, was.warranty, v.warranty.trim()], delivery: [v.delivery, was.delivery, v.delivery.trim()],
      madeToOrder: [v.madeToOrder, was.madeToOrder, v.madeToOrder], install: [[v.installMode, v.installPrice], [was.installMode, was.installPrice], { mode: v.installMode, price: v.installMode === "offered" ? num(v.installPrice) : null }],
      photos: [v.photos.map((x) => x.send), was.photos.map((x) => x.send), v.photos.map((x) => x.send)],
      options: [v.options, was.options, v.options.map((o) => ({ id: o.id, values: o.values.map((x) => ({ id: x.id, priceDelta: x.priceDelta, available: x.available })) }))],
    };
    const body = Object.fromEntries(Object.entries(all).filter(([, [a, b]]) => JSON.stringify(a) !== JSON.stringify(b)).map(([k, [, , send]]) => [k, send]));
    if (!Object.keys(body).length) return setMessage({ ok: true, text: "Nothing to save: you haven't changed anything." });
    if ("department" in body) body.group = v.group;
    if ("stock" in body) body.stockWas = p.stock;
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      const r = await api<{ product: HouseProductFull }>(`/api/vendor/house/products/${encodeURIComponent(p.slug)}`, { method: "PATCH", body });
      setP(r.product);
      setV(start(r.product));
      router.refresh(); // the page's heading is the product's name
      setMessage({ ok: true, text: "Saved. The shop shows it now." });
    } catch (err) {
      if (err instanceof ApiFailure) setErrors(err.fields);
      setMessage({ ok: false, text: err instanceof ApiFailure ? err.message : "Couldn't save. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  const err = (k: string) => (errors[k] ? <p className="mt-1 text-xs text-danger">{errors[k]}</p> : null);
  const text = (k: "title" | "code" | "price" | "mrp" | "stock" | "warranty" | "delivery" | "installPrice", label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className="label" htmlFor={`hf-${k}`}>{label}</label>
      <input id={`hf-${k}`} className="field w-full" value={v[k]} onChange={(e) => set(k, e.target.value)} {...props} />
      {err(k)}
    </div>
  );
  const area = (k: "summary" | "highlights" | "specs", label: string, rows: number, hint?: string) => (
    <div>
      <label className="label" htmlFor={`hf-${k}`}>{label}</label>
      <textarea id={`hf-${k}`} className="field w-full" rows={rows} value={v[k]} onChange={(e) => set(k, e.target.value)} />
      {hint && <p className="mt-1 text-xs text-dim">{hint}</p>}
      {err(k)}
    </div>
  );

  return (
    <form onSubmit={save} noValidate className="mt-6 max-w-4xl space-y-6">
      <fieldset className="card space-y-4 p-5">
        <legend className="eyebrow px-1">Name</legend>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">{text("title", "Product name", { maxLength: 200 })}{text("code", "Model number or SKU", { maxLength: 64 })}</div>
      </fieldset>

      <fieldset className="card space-y-4 p-5">
        <legend className="eyebrow px-1">Price and stock</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          {text("price", gst ? "Price (₹, GST included)" : "Price (₹)", { inputMode: "numeric", placeholder: "On request" })}
          {text("mrp", "MRP (₹)", { inputMode: "numeric" })}
          {text("stock", "Stock", { inputMode: "numeric", placeholder: "Not counted" })}
        </div>
        <p className="text-xs text-dim">Leave stock empty if you don&apos;t count it. A number goes down with every order and back up when one is cancelled.</p>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Selling">
          {SALE.map((s) => (
            <label key={s.id} className={`cursor-pointer border p-3 text-sm ${v.sale === s.id ? "border-accent bg-accent/10" : "border-tint/15"}`}>
              <input type="radio" name="sale" className="sr-only" checked={v.sale === s.id} onChange={() => set("sale", s.id)} />
              <span className="font-bold">{s.label}</span>
              <span className="mt-1 block text-xs text-ash">{s.text}</span>
            </label>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.status === "hidden"} onChange={(e) => set("status", e.target.checked ? "hidden" : "live")} /> Hide it from the shop completely</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.madeToOrder} onChange={(e) => set("madeToOrder", e.target.checked)} /> Made to order</label>
      </fieldset>

      <fieldset className="card space-y-4 p-5">
        <legend className="eyebrow px-1">Installation</legend>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Installation">
          {INSTALL.map((s) => (
            <label key={s.id} className={`cursor-pointer border p-3 text-sm ${v.installMode === s.id ? "border-accent bg-accent/10" : "border-tint/15"}`}>
              <input type="radio" name="install" className="sr-only" checked={v.installMode === s.id} onChange={() => set("installMode", s.id)} />
              <span className="font-bold">{s.label}</span>
              <span className="mt-1 block text-xs text-ash">{s.text}</span>
            </label>
          ))}
        </div>
        {v.installMode === "offered" && (
          <div className="max-w-xs">
            {text("installPrice", "Installation price (₹)", { inputMode: "numeric", placeholder: "Such as 1500" })}
            <p className="mt-1 text-xs text-dim">Added for each piece when the customer picks installation. 0 shows “Installation included”.</p>
          </div>
        )}
        {err("install")}
      </fieldset>

      {v.options.length > 0 && (
        <fieldset className="card space-y-4 p-5">
          <legend className="eyebrow px-1">Choices</legend>
          {v.options.map((o, oi) => (
            <div key={o.id}>
              <p className="label">{o.name}</p>
              <ul className="grid gap-2">
                {o.values.map((x, xi) => {
                  const change = (patch: Partial<typeof x>) => set("options", v.options.map((a, i) => (i !== oi ? a : { ...a, values: a.values.map((b, j) => (j !== xi ? b : { ...b, ...patch })) })));
                  return (
                    <li key={x.id} className="flex flex-wrap items-center gap-3 text-sm">
                      <span className="min-w-40 flex-1">{x.label}</span>
                      <label className="text-xs text-ash">adds ₹ <input className="field ml-1 h-9 w-24 text-right tnum" type="number" step={1} value={x.priceDelta} onChange={(e) => change({ priceDelta: Math.round(Number(e.target.value) || 0) })} aria-label={`${o.name}, ${x.label}: price added`} /></label>
                      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={x.available} onChange={(e) => change({ available: e.target.checked })} /> Available</label>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </fieldset>
      )}

      <fieldset className="card space-y-4 p-5">
        <legend className="eyebrow px-1">Details</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="hf-dept">Department</label>
            <select id="hf-dept" className="field w-full" value={v.department} onChange={(e) => { const d = DEPARTMENTS.find((x) => x.slug === e.target.value)!; setV((x) => ({ ...x, department: d.slug as DepartmentSlug, group: d.groups[0]!.slug })); }}>
              {DEPARTMENTS.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="hf-group">Group</label>
            <select id="hf-group" className="field w-full" value={v.group} onChange={(e) => set("group", e.target.value)}>
              {dept.groups.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
            </select>
            {err("group")}
          </div>
        </div>
        {area("summary", "Description", 5)}
        {area("highlights", "Highlights", 5, "One per line.")}
        {area("specs", "Details table", 6, "One per line, such as “Material: Cotton”.")}
        <div className="grid gap-4 sm:grid-cols-2">
          {text("warranty", "Warranty")}
          {text("delivery", "Delivery time")}
        </div>
      </fieldset>

      <fieldset className="card space-y-3 p-5">
        <legend className="eyebrow px-1">Cars it fits</legend>
        <ul className="flex flex-wrap gap-2">
          {v.fitment.map((f) => (
            <li key={f}><button type="button" className="chip" onClick={() => set("fitment", v.fitment.filter((x) => x !== f))} aria-label={`Remove ${carName(f)}`}>{carName(f)} ✕</button></li>
          ))}
          {v.fitment.length === 0 && <li className="text-sm text-ash">None listed: the page says the fit is confirmed before sending.</li>}
        </ul>
        <input className="field w-full sm:w-80" value={car} onChange={(e) => setCar(e.target.value)} placeholder="Add a car: Creta, Thar…" aria-label="Add a car" />
        <div className="flex flex-wrap gap-2">
          {found.map((m) => <button key={m.slug} type="button" className="chip" onClick={() => { set("fitment", [...v.fitment.filter((x) => x !== "universal"), m.slug]); setCar(""); }}>+ {m.brand} {m.name}</button>)}
          {!v.fitment.includes("universal") && <button type="button" className="chip" onClick={() => set("fitment", ["universal"])}>+ Fits any car</button>}
        </div>
      </fieldset>

      <fieldset className="card space-y-3 p-5">
        <legend className="eyebrow px-1">Photos</legend>
        <ul className="flex flex-wrap gap-3">
          {v.photos.map((ph, i) => (
            <li key={ph.key} className="w-28 border border-tint/15">
              <span className="relative block h-28 bg-white">{ph.src && <Image src={ph.src} alt={`Photo ${i + 1}`} fill sizes="112px" className="object-contain" />}</span>
              <span className="flex justify-between text-sm">
                <button type="button" className="p-2 disabled:opacity-30" disabled={i === 0} onClick={() => movePhoto(i, i - 1)} aria-label={`Move photo ${i + 1} earlier`}>◀</button>
                <button type="button" className="p-2 text-danger" onClick={() => set("photos", v.photos.filter((x) => x.key !== ph.key))} aria-label={`Remove photo ${i + 1}`}>✕</button>
                <button type="button" className="p-2 disabled:opacity-30" disabled={i === v.photos.length - 1} onClick={() => movePhoto(i, i + 1)} aria-label={`Move photo ${i + 1} later`}>▶</button>
              </span>
            </li>
          ))}
          <li>
            <label className={`grid h-28 w-28 cursor-pointer place-items-center border border-dashed border-tint/25 text-center text-xs text-ash ${uploading ? "opacity-50" : "hover:border-accent hover:text-accent"}`}>
              {uploading ? "Uploading…" : "+ Add photos"}
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={uploading} onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} />
            </label>
          </li>
        </ul>
        <p className="text-xs text-dim">The first photo is the cover. JPG, PNG or WebP, up to 25 MB each.</p>
        {err("photos")}
      </fieldset>

      <div className="sticky bottom-16 flex flex-wrap items-center gap-4 border-t border-tint/10 bg-void py-4 lg:bottom-0">
        <button type="submit" className="btn btn-primary" disabled={busy || uploading}>{busy ? "Saving…" : "Save"}</button>
        {p.status === "live" && <Link href={productHref(p.slug)} target="_blank" className="text-sm text-accent underline underline-offset-4">See it in the shop</Link>}
        {message && <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-ash" : "text-danger"}`}>{message.text}</p>}
      </div>
    </form>
  );
}
