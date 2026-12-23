"use client";

import Image from "next/image";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { MEDIA } from "@/lib/media";
import { rupees } from "@/lib/format";
import { api, ApiFailure } from "@/lib/vendor/client";
import type { HouseProduct, HouseState } from "@/lib/server/house-store";

const STATES: { id: HouseState | "all" | "low"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "selling", label: "On sale" },
  { id: "soon", label: "Coming soon" },
  { id: "low", label: "Low stock" },
  { id: "out", label: "Out of stock" },
  { id: "no_price", label: "No price" },
  { id: "hidden", label: "Hidden" },
];
const LABEL: Record<HouseState, { text: string; cls: string }> = {
  selling: { text: "On sale", cls: "text-accent" },
  soon: { text: "Coming soon", cls: "text-gold" },
  out: { text: "Out of stock", cls: "text-danger" },
  no_price: { text: "No price", cls: "text-dim" },
  hidden: { text: "Hidden", cls: "text-dim" },
};
const INSTALL: Record<HouseProduct["install"]["mode"], (price: number | null) => string> = {
  offered: (n) => (n === null ? "Installation: price not set" : n === 0 ? "Installation included" : `Installation ${rupees(n)}`),
  self: () => "Self installation",
  none: () => "No installation required",
};
const LOW = 3;
const PAGE = 50;
const isLow = (p: HouseProduct) => p.state === "selling" && p.stock !== null && p.stock <= LOW;

const inState = (p: HouseProduct, s: (typeof STATES)[number]["id"]) => s === "all" || (s === "low" ? isLow(p) : p.state === s);

/** Riderzpro's own range: find a product, change its price, stock or sale here, or open it for the rest. */
export function HouseProducts({ initial, initialState = "all" }: { initial: HouseProduct[]; initialState?: (typeof STATES)[number]["id"] }) {
  const [products, setProducts] = useState(initial);
  const [q, setQ] = useState("");
  const [brand, setBrand] = useState("");
  const [state, setState] = useState(initialState);
  const [shown, setShown] = useState(PAGE);
  const find = useDeferredValue(q.trim().toLowerCase());
  const brands = useMemo(() => [...new Set(initial.map((p) => p.brand))].sort(), [initial]);

  const matching = useMemo(
    () => products.filter((p) => (!brand || p.brand === brand) && find.split(/\s+/).every((w) => `${p.title} ${p.code ?? ""} ${p.brand} ${p.groupName}`.toLowerCase().includes(w))),
    [products, brand, find],
  );
  const list = matching.filter((p) => inState(p, state));
  const onSaved = (next: HouseProduct) => setProducts((all) => all.map((p) => (p.slug === next.slug ? { ...p, ...next } : p)));

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <label className="label" htmlFor="hp-q">Search</label>
          <input id="hp-q" className="field w-full" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} placeholder="Name, model number or type" />
        </div>
        <div>
          <label className="label" htmlFor="hp-brand">Brand</label>
          <select id="hp-brand" className="field" value={brand} onChange={(e) => { setBrand(e.target.value); setShown(PAGE); }}>
            <option value="">All brands</option>
            {brands.map((b) => <option key={b}>{b}</option>)}
          </select>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Show">
        {STATES.map((s) => (
          <button key={s.id} type="button" aria-pressed={state === s.id} onClick={() => { setState(s.id); setShown(PAGE); }} className={`chip ${state === s.id ? "chip-active" : ""}`}>
            {s.label} <span className="ml-1 tnum opacity-70">{matching.filter((p) => inState(p, s.id)).length}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="mt-8 text-sm text-ash">Nothing here with that search.</p>
      ) : (
        <ul className="mt-5 grid gap-2">
          {list.slice(0, shown).map((p) => <Row key={p.slug} p={p} onSaved={onSaved} />)}
        </ul>
      )}
      {list.length > shown && (
        <button type="button" className="btn btn-outline btn-sm mt-5" onClick={() => setShown(shown + PAGE)}>Show more ({list.length - shown} left)</button>
      )}
    </div>
  );
}

const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(/[₹,\s]/g, "")));
const str = (n: number | null) => (n === null ? "" : String(n));

function Row({ p, onSaved }: { p: HouseProduct; onSaved: (p: HouseProduct) => void }) {
  const [edit, setEdit] = useState<{ title: string; price: string; mrp: string; stock: string; mode: HouseProduct["install"]["mode"]; fitting: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ product: HouseProduct }>(`/api/vendor/house/products/${encodeURIComponent(p.slug)}`, { method: "PATCH", body });
      onSaved(r.product);
      setEdit(null);
    } catch (e) {
      setError(e instanceof ApiFailure ? (Object.values(e.fields)[0] ?? e.message) : "Couldn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    const fitting = edit!.mode === "offered" ? num(edit!.fitting) : null;
    const install = edit!.mode !== p.install.mode || fitting !== p.install.price ? { install: { mode: edit!.mode, price: fitting } } : {};
    const title = edit!.title.trim();
    if (title.length < 3) return setError("Enter the product name.");
    const body = { ...(title !== p.title ? { title } : {}), price: num(edit!.price), mrp: num(edit!.mrp), stock: num(edit!.stock), stockWas: p.stock, ...install };
    if ([body.price, body.mrp, body.stock, fitting].some((n) => n !== null && (!Number.isInteger(n) || n < 0))) return setError("Use whole numbers.");
    void send(body);
  };
  const photo = p.photo?.kind === "media" ? MEDIA[p.photo.key]?.src : p.photo?.src;
  const box = (k: "price" | "mrp" | "stock" | "fitting", label: string, empty: string) => (
    <label className="grid text-xs text-ash">
      {label}
      <input className="field mt-1 h-10 w-28 text-right tnum" inputMode="numeric" value={edit![k]} placeholder={empty} onChange={(e) => setEdit({ ...edit!, [k]: e.target.value })} />
    </label>
  );

  return (
    <li className={`card p-3 ${p.status === "hidden" ? "opacity-70" : ""}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="relative block h-14 w-14 shrink-0 overflow-hidden bg-white">
          {photo && <Image src={photo} alt="" fill sizes="56px" className="object-contain" />}
        </span>
        <div className="min-w-40 flex-1">
          <Link href={`/vendor/dashboard/products/${encodeURIComponent(p.slug)}`} className="text-sm font-semibold text-chalk hover:text-accent">{p.title}</Link>
          <p className="text-xs text-dim">{[p.brand, p.code, p.groupName].filter(Boolean).join(" · ")}</p>
          <p className={`text-xs font-bold ${LABEL[p.state].cls}`}>
            {LABEL[p.state].text}
            <span className="ml-2 font-normal text-dim">{INSTALL[p.install.mode](p.install.price)}</span>
            {isLow(p) && <span className="ml-2 text-gold">Only {p.stock} left</span>}
          </p>
        </div>
        {edit ? (
          <form className="flex w-full flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <label className="grid w-full text-xs text-ash">
              Product name
              <input className="field mt-1 h-10 w-full" value={edit.title} maxLength={200} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
            </label>
            {box("price", "Price", "On request")}
            {box("mrp", "MRP", "None")}
            {box("stock", "Stock", "Not counted")}
            <label className="grid text-xs text-ash">
              Installation
              <select className="field mt-1 h-10 text-sm" value={edit.mode} onChange={(e) => setEdit({ ...edit, mode: e.target.value as typeof edit.mode })}>
                <option value="offered">On, for a price</option>
                <option value="self">Self installation</option>
                <option value="none">Not required</option>
              </select>
            </label>
            {edit.mode === "offered" && box("fitting", "Installation ₹", "Set a price")}
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
            <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => { setEdit(null); setError(null); }}>Cancel</button>
          </form>
        ) : (
          <>
            <p className="w-20 text-right text-sm tnum">
              <strong>{p.price === null ? "On request" : rupees(p.price)}</strong>
              {p.mrp !== null && p.price !== null && p.mrp > p.price && <span className="block text-xs text-dim line-through">{rupees(p.mrp)}</span>}
            </p>
            <p className="w-20 text-right text-xs tnum">{p.stock === null ? <span className="text-dim">Not counted</span> : `${p.stock} in stock`}</p>
            <div className="flex gap-2">
              {p.state === "soon" && p.price !== null && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void send({ sale: "on" })}>Sell now</button>}
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setEdit({ title: p.title, price: str(p.price), mrp: str(p.mrp), stock: str(p.stock), mode: p.install.mode, fitting: str(p.install.price) })} aria-label={`Change the name, price, stock and installation of ${p.title}`}>Quick edit</button>
            </div>
          </>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
    </li>
  );
}
