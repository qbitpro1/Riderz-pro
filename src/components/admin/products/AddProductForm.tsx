"use client";

import { useGst } from "@/components/tax/GstContext";
import Link from "next/link";
import { useMemo, useState } from "react";
import { api, ApiFailure } from "@/lib/vendor/client";
import { DEPARTMENTS, type DepartmentSlug } from "@/lib/data/taxonomy";
import { ALL_MODELS } from "@/lib/data/vehicles";
import { MAX_PHOTOS, slugify, HOUSE_BRAND_NAME, type ListingInput } from "@/lib/catalog/listing-import";
import { productHref } from "@/lib/store/types";
import { PhotoPicker, type PickedPhoto } from "@/components/admin/showcase/PhotoPicker";

type Family = { family: string; familyName: string; members: number };

const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(/[₹,\s]/g, "")));

/**
 * Add one product that Riderzpro sells, its own or another maker's: details, price and stock, the cars it fits, photos and,
 * for a product sold in many cars or colours, its listing family (the car and colour pickers on the
 * product page). After a save the family, department and photos stay filled in, so the next car of
 * the same cover is quick to add.
 */
export function AddProductForm({ families, apiBase = "/api/admin" }: { families: Family[]; /** The seller panel uses the same form with its own routes. */ apiBase?: string }) {
  const gst = useGst();
  const [sku, setSku] = useState("");
  const [title, setTitle] = useState("");
  const [brand, setBrand] = useState(HOUSE_BRAND_NAME);
  const [department, setDepartment] = useState<DepartmentSlug>("covers-guards");
  const [group, setGroup] = useState("exterior");
  const [sub, setSub] = useState("Car covers");
  const [price, setPrice] = useState("");
  const [mrp, setMrp] = useState("");
  const [stock, setStock] = useState("");
  const [summary, setSummary] = useState("");
  const [bullets, setBullets] = useState<string[]>(["", "", "", "", ""]);
  const [specs, setSpecs] = useState<{ label: string; value: string }[]>([{ label: "Material", value: "" }]);
  const [fitment, setFitment] = useState<string[]>([]);
  const [carSearch, setCarSearch] = useState("");
  const [warranty, setWarranty] = useState("");
  const [keywords, setKeywords] = useState("");
  const [inFamily, setInFamily] = useState(true);
  const [familyName, setFamilyName] = useState(`${HOUSE_BRAND_NAME} Car Body Cover`);
  const [car, setCar] = useState("");
  const [colour, setColour] = useState("");
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<{ slug: string; created: boolean; title: string } | null>(null);

  const dept = DEPARTMENTS.find((d) => d.slug === department)!;
  const grp = dept.groups.find((g) => g.slug === group) ?? dept.groups[0];
  const subs = grp.subs.length ? grp.subs : [grp.name];

  const carMatches = useMemo(() => {
    const q = carSearch.trim().toLowerCase();
    if (q.length < 2) return [];
    return ALL_MODELS.filter((m) => `${m.brand} ${m.name}`.toLowerCase().includes(q) && !fitment.includes(m.slug)).slice(0, 8);
  }, [carSearch, fitment]);

  const addCar = (slug: string) => {
    const m = ALL_MODELS.find((x) => x.slug === slug);
    setFitment((f) => [...f, slug]);
    setCarSearch("");
    // The first car picked names the family member, e.g. "Hyundai Creta".
    if (m && !car) setCar(`${m.brand} ${m.name}`);
  };

  const listing = (): ListingInput => ({
    sku: sku.trim().toUpperCase(),
    brand: brand.trim() || HOUSE_BRAND_NAME,
    title: title.trim(),
    department,
    group: grp.slug,
    sub,
    price: num(price),
    mrp: num(mrp) ?? num(price),
    stock: num(stock),
    summary: summary.trim() || null,
    highlights: bullets.map((b) => b.trim()).filter(Boolean),
    specs: [
      ...(colour.trim() ? [{ label: "Colour", value: colour.trim() }] : []),
      ...specs.map((s) => ({ label: s.label.trim(), value: s.value.trim() })).filter((s) => s.label && s.value && s.label !== "Colour"),
    ],
    fitment,
    warranty: warranty.trim() || null,
    keywords: [keywords, car, colour].filter(Boolean).join(" ").toLowerCase(),
    variant: inFamily && familyName.trim() ? { family: slugify(familyName), familyName: familyName.trim(), car: car.trim() || null, colour: colour.trim() || null } : null,
  });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const l = listing();
      const res = await api<{ slug: string; created: boolean }>(`${apiBase}/products`, { method: "POST", body: { listing: l, photos: photos.map((p) => p.id) } });
      setSaved({ ...res, title: l.title });
      // Ready for the next member of the same family: the car-specific fields are cleared.
      setSku("");
      setTitle("");
      setCar("");
      setFitment([]);
      setStock("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      if (err instanceof ApiFailure) {
        setFields(Object.fromEntries(Object.entries(err.fields).map(([k, v]) => [k.replace(/^listing\./, ""), v])));
        setError(err.message);
      } else setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const fe = (k: string) => (fields[k] ? <p className="mt-1 text-xs text-danger">{fields[k]}</p> : null);

  return (
    <form onSubmit={save} className="mt-8 space-y-8" noValidate>
      {saved && (
        <p role="status" className="border border-accent/40 bg-accent/10 p-3 text-sm">
          {saved.created ? "Added" : "Updated"} <span className="font-semibold">{saved.title}</span>. It is live now.{" "}
          <Link href={productHref(saved.slug)} className="text-accent underline underline-offset-4" target="_blank">View on the site</Link>
          <span className="block text-xs text-ash">The family, price, text and photos are kept below: change the car and SKU to add the next one.</span>
        </p>
      )}

      <fieldset className="card space-y-4 p-5">
        <legend className="eyebrow px-1">Product</legend>
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_2fr]">
          <div>
            <label className="label" htmlFor="ap-sku">SKU</label>
            <input id="ap-sku" className="field w-full" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="RP-CC-CRETA-BLK" required />
            {fe("sku")}
          </div>
          <div>
            <label className="label" htmlFor="ap-brand">Brand</label>
            <input
              id="ap-brand"
              className="field w-full"
              value={brand}
              maxLength={60}
              onChange={(e) => {
                const next = e.target.value;
                // The family's name follows the brand, unless it was changed by hand.
                setFamilyName((f) => (f === `${brand} Car Body Cover` ? `${next} Car Body Cover` : f));
                setBrand(next);
              }}
              placeholder={HOUSE_BRAND_NAME}
            />
            {fe("brand")}
          </div>
          <div>
            <label className="label" htmlFor="ap-title">Product name</label>
            <input id="ap-title" className="field w-full" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Riderzpro Car Body Cover for Hyundai Creta — Black" required />
            {fe("title")}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="ap-dept">Department</label>
            <select
              id="ap-dept"
              className="field w-full"
              value={department}
              onChange={(e) => {
                const d = DEPARTMENTS.find((x) => x.slug === e.target.value)!;
                setDepartment(d.slug);
                setGroup(d.groups[0].slug);
                setSub(d.groups[0].subs[0] ?? d.groups[0].name);
              }}
            >
              {DEPARTMENTS.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ap-group">Group</label>
            <select
              id="ap-group"
              className="field w-full"
              value={grp.slug}
              onChange={(e) => {
                const g = dept.groups.find((x) => x.slug === e.target.value)!;
                setGroup(g.slug);
                setSub(g.subs[0] ?? g.name);
              }}
            >
              {dept.groups.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
            </select>
            {fe("group")}
          </div>
          <div>
            <label className="label" htmlFor="ap-sub">Shelf</label>
            <select id="ap-sub" className="field w-full" value={sub} onChange={(e) => setSub(e.target.value)}>
              {subs.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
      </fieldset>

      <fieldset className="card space-y-4 p-5">
        <legend className="eyebrow px-1">Price and stock</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="ap-price">Selling price (₹{gst ? ", incl. GST" : ""})</label>
            <input id="ap-price" className="field w-full" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="981" />
            {fe("price")}
          </div>
          <div>
            <label className="label" htmlFor="ap-mrp">MRP (₹)</label>
            <input id="ap-mrp" className="field w-full" inputMode="numeric" value={mrp} onChange={(e) => setMrp(e.target.value)} placeholder="1860" />
            {fe("mrp")}
          </div>
          <div>
            <label className="label" htmlFor="ap-stock">Stock</label>
            <input id="ap-stock" className="field w-full" inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value)} placeholder="Leave empty: not counted" />
            {fe("stock")}
          </div>
        </div>
        <p className="text-xs text-dim">No price shows &quot;Price on request&quot;. Stock 0 shows &quot;Out of stock&quot;; empty stock is never counted down.</p>
      </fieldset>

      <fieldset className="card space-y-4 p-5">
        <legend className="eyebrow px-1">Listing family (car and colour pickers)</legend>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 h-5 w-5 accent-accent" checked={inFamily} onChange={(e) => setInFamily(e.target.checked)} />
          <span>
            Sold in many cars or colours under one listing
            <span className="block text-xs text-dim">Every product with the same family name shows on one page with a car-model grid and colour buttons, like a marketplace listing. The shop shows one card per family and colour.</span>
          </span>
        </label>
        {inFamily && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="ap-family">Family name</label>
              <input id="ap-family" className="field w-full" list="ap-families" value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
              <datalist id="ap-families">
                {families.map((f) => <option key={f.family} value={f.familyName}>{`${f.members} products`}</option>)}
              </datalist>
            </div>
            <div>
              <label className="label" htmlFor="ap-car">Car model</label>
              <input id="ap-car" className="field w-full" value={car} onChange={(e) => setCar(e.target.value)} placeholder="Hyundai Creta" />
            </div>
            <div>
              <label className="label" htmlFor="ap-colour">Colour</label>
              <input id="ap-colour" className="field w-full" list="ap-colours" value={colour} onChange={(e) => setColour(e.target.value)} placeholder="Black" />
              <datalist id="ap-colours">
                {["Black", "Silver", "Grey", "Jungle Camo", "Military Green", "Blue"].map((c) => <option key={c} value={c} />)}
              </datalist>
            </div>
          </div>
        )}
      </fieldset>

      <fieldset className="card space-y-3 p-5">
        <legend className="eyebrow px-1">Fits these cars</legend>
        <ul className="flex flex-wrap gap-2">
          {fitment.map((slug) => {
            const m = ALL_MODELS.find((x) => x.slug === slug);
            return (
              <li key={slug} className="chip chip-active gap-2 text-xs">
                {m ? `${m.brand} ${m.name}` : slug}
                <button type="button" aria-label={`Remove ${m?.name ?? slug}`} onClick={() => setFitment((f) => f.filter((x) => x !== slug))}>✕</button>
              </li>
            );
          })}
        </ul>
        <div className="relative max-w-md">
          <label className="label" htmlFor="ap-car-search">Add a car</label>
          <input id="ap-car-search" className="field w-full" value={carSearch} onChange={(e) => setCarSearch(e.target.value)} placeholder="Type a car, e.g. Creta" autoComplete="off" />
          {carMatches.length > 0 && (
            <ul className="absolute z-10 mt-1 w-full border border-tint/15 bg-carbon text-sm shadow-lg">
              {carMatches.map((m) => (
                <li key={m.slug}>
                  <button type="button" className="w-full px-3 py-2 text-left hover:bg-tint/10" onClick={() => addCar(m.slug)}>
                    {m.brand} {m.name} <span className="text-xs text-dim">{m.body}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="text-xs text-dim">The product shows on each car&apos;s accessories page and in &quot;Shop by car&quot;. Leave empty for universal products.</p>
      </fieldset>

      <fieldset className="card space-y-4 p-5">
        <legend className="eyebrow px-1">Description</legend>
        <div>
          <label className="label" htmlFor="ap-summary">About this product</label>
          <textarea id="ap-summary" className="field min-h-28 w-full py-2" value={summary} onChange={(e) => setSummary(e.target.value)} />
        </div>
        <div className="space-y-2">
          <p className="label">Bullet points</p>
          {bullets.map((b, i) => (
            <input key={i} aria-label={`Bullet point ${i + 1}`} className="field w-full" value={b} onChange={(e) => setBullets((x) => x.map((v, j) => (j === i ? e.target.value : v)))} placeholder={i === 0 ? "Water-resistant, double-stitched fabric" : ""} />
          ))}
        </div>
        <div className="space-y-2">
          <p className="label">Specifications</p>
          {specs.map((s, i) => (
            <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
              <input aria-label="Specification name" className="field" value={s.label} onChange={(e) => setSpecs((x) => x.map((v, j) => (j === i ? { ...v, label: e.target.value } : v)))} placeholder="Material" />
              <input aria-label="Specification value" className="field" value={s.value} onChange={(e) => setSpecs((x) => x.map((v, j) => (j === i ? { ...v, value: e.target.value } : v)))} placeholder="190T silver-coated polyester" />
              <button type="button" className="btn btn-outline btn-sm" aria-label="Remove specification" onClick={() => setSpecs((x) => x.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setSpecs((x) => [...x, { label: "", value: "" }])}>+ Add specification</button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="ap-warranty">Warranty</label>
            <input id="ap-warranty" className="field w-full" value={warranty} onChange={(e) => setWarranty(e.target.value)} placeholder="6 months against stitching defects" />
          </div>
          <div>
            <label className="label" htmlFor="ap-keywords">Search keywords</label>
            <input id="ap-keywords" className="field w-full" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="car cover, body cover, waterproof" />
          </div>
        </div>
      </fieldset>

      <fieldset className="card p-5">
        <legend className="eyebrow px-1">Photos</legend>
        <PhotoPicker uploadTo={`${apiBase}/uploads`} kind="catalog_photo" photos={photos} onChange={setPhotos} max={MAX_PHOTOS} />
      </fieldset>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save and publish"}</button>
        <Link href="/admin/products" className="btn btn-outline">Back to products</Link>
      </div>
    </form>
  );
}
