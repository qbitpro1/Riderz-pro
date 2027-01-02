"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { findCars } from "@/lib/catalog/car-names";
import { rupees } from "@/lib/format";

export type CarChoice = { car: string; href: string; on: boolean; out: boolean; price: number | null; mrp: number | null };

/** More cars than this and the list gets a search box and scrolls inside its own frame. */
const SEARCH_FROM = 18;
/** The cars of a listing family, each a link to its own page with its own price. */
export function CarGrid({ cars, bike }: { cars: CarChoice[]; bike: boolean }) {
  const id = useId();
  const [q, setQ] = useState("");
  const shown = findCars(cars, q);
  const what = bike ? "bike" : "car";
  return (
    <>
      {cars.length > SEARCH_FROM && (
        <>
          <label htmlFor={id} className="sr-only">Find your {what}</label>
          <input id={id} type="search" className="field mt-2" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Find your ${what}: type a model`} autoComplete="off" maxLength={40} />
          <p role="status" className="sr-only">{q ? `${shown.length} models` : ""}</p>
        </>
      )}
      {shown.length === 0 ? (
        <p className="mt-3 text-sm text-ash">We don&apos;t have this for &quot;{q}&quot; yet.</p>
      ) : (
        <ul className={`mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 ${cars.length > SEARCH_FROM ? "max-h-[26rem] overflow-y-auto pr-1" : ""}`}>
          {shown.map((c) => (
            <li key={c.href}>
              <Link
                href={c.href}
                scroll={false}
                prefetch={cars.length > SEARCH_FROM ? false : undefined}
                aria-current={c.on ? "true" : undefined}
                className={`flex h-full flex-col border p-2.5 text-left transition-colors ${c.on ? "border-accent bg-accent/10" : "border-tint/15 hover:border-tint/40"}`}
              >
                <span className="line-clamp-2 text-sm font-semibold leading-snug">{c.car}</span>
                <span className="mt-1.5 text-sm font-bold tnum">{c.price !== null ? rupees(c.price) : "Price on request"}</span>
                {c.mrp !== null && c.price !== null && c.mrp > c.price && <span className="text-xs text-dim line-through tnum">{rupees(c.mrp)}</span>}
                {c.out && <span className="mt-0.5 text-[11px] text-danger">Out of stock</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
