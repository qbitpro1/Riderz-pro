"use client";

import { useEffect, useState } from "react";
import { BRANDS } from "@/lib/data/vehicles";
import { api } from "@/lib/vendor/client";
import type { VendorProduct } from "@/lib/vendor/types";

export type OptionsState = { on: boolean; listing: string; colour: string; size: string; car: string };

export const NO_OPTIONS: OptionsState = { on: false, listing: "", colour: "", size: "", car: "" };

/** The form's options as the API takes them (null: a product on its own). */
export function optionsPayload(o: OptionsState) {
  return o.on ? { listing: o.listing.trim(), colour: o.colour.trim() || null, size: o.size.trim() || null, car: o.car || null } : null;
}

/**
 * "Options" on the product form: this product as one colour / size / car-model option of a listing.
 * Products with the same listing name show on one page of the website with pickers, each with its
 * own price, stock and photos. Picking a car adds it to Fits (an option for one car must fit it).
 */
export function ProductOptions({
  value,
  onChange,
  onCarPicked,
  disabled,
  error,
}: {
  value: OptionsState;
  onChange: (next: OptionsState) => void;
  onCarPicked: (slug: string) => void;
  disabled?: boolean;
  error?: string;
}) {
  // The seller's own listing names, to pick from.
  const [listings, setListings] = useState<{ name: string; count: number }[]>([]);
  useEffect(() => {
    let live = true;
    api<{ products: VendorProduct[] }>("/api/vendor/products")
      .then((r) => {
        if (!live) return;
        const count = new Map<string, number>();
        for (const p of r.products) if (p.variant) count.set(p.variant.listing, (count.get(p.variant.listing) ?? 0) + 1);
        setListings([...count].map(([name, n]) => ({ name, count: n })).sort((a, b) => a.name.localeCompare(b.name)));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const set = (patch: Partial<OptionsState>) => onChange({ ...value, ...patch });
  const field = "field";
  const invalid = error ? { "aria-invalid": true as const, "aria-describedby": "e-variant" } : {};

  return (
    <div id="f-variant" tabIndex={-1} className="outline-none">
      <p className="label">Options</p>
      <label className="flex min-h-11 items-start gap-2.5 text-sm text-ash">
        <input type="checkbox" className="mt-1" checked={value.on} onChange={(e) => set({ on: e.target.checked })} disabled={disabled} />
        <span>
          This product is one option of a listing (a colour, size or car model). Options with the same listing name show on one page of the
          website with pickers; each keeps its own price, stock, SKU and photos.
        </span>
      </label>

      {value.on && (
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label htmlFor="f-listing" className="label">
              Listing name
            </label>
            <input
              {...invalid}
              id="f-listing"
              className={field}
              value={value.listing}
              maxLength={80}
              list="listing-suggestions"
              placeholder="e.g. Premium Car Body Cover"
              onChange={(e) => set({ listing: e.target.value })}
              disabled={disabled}
              autoComplete="off"
            />
            <datalist id="listing-suggestions">
              {listings.map((l) => (
                <option key={l.name} value={l.name}>
                  {`${l.count} option${l.count === 1 ? "" : "s"}`}
                </option>
              ))}
            </datalist>
            <p className="mt-1.5 text-xs text-dim">Type the same name on every option of the listing, or pick one you already have.</p>
          </div>
          <div>
            <label htmlFor="f-colour" className="label">
              Colour
            </label>
            <input {...invalid} id="f-colour" className={field} value={value.colour} maxLength={40} placeholder="e.g. Black" onChange={(e) => set({ colour: e.target.value })} disabled={disabled} autoComplete="off" />
          </div>
          <div>
            <label htmlFor="f-size" className="label">
              Size
            </label>
            <input id="f-size" className={field} value={value.size} maxLength={40} placeholder="e.g. L, 5-seater" onChange={(e) => set({ size: e.target.value })} disabled={disabled} autoComplete="off" />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="f-car" className="label">
              Car model
            </label>
            <select
              id="f-car"
              className={field}
              value={value.car}
              onChange={(e) => {
                set({ car: e.target.value });
                if (e.target.value) onCarPicked(e.target.value);
              }}
              disabled={disabled}
            >
              <option value="">Not per car model</option>
              {BRANDS.map((b) => (
                <optgroup key={b.slug} label={b.name}>
                  {b.models.map((m) => (
                    <option key={m.slug} value={m.slug}>
                      {b.name} {m.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-dim">Give each option at least one of colour, size or car model.</p>
          </div>
        </div>
      )}
      {error && (
        <p id="e-variant" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
