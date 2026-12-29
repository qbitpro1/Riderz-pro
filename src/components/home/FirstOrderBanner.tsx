"use client";

import Link from "next/link";
import { useState } from "react";

/** Enough copies that one half is wider than any screen: the line moves by half and starts again unseen. */
const COPIES = 8;

/**
 * The moving line at the top of the home page: what a new customer gets off, and the code. It stands still
 * while a mouse or the keyboard is on it, once paused, and when less motion is asked for (globals.css).
 */
export function FirstOrderBanner({ offer, code }: { offer: string; code: string }) {
  const [paused, setPaused] = useState(false);
  return (
    <div className="bg-void pt-14 md:pt-[68px]">
      <div className="offer-line relative flex h-11 items-center overflow-hidden bg-accent text-on-accent" data-paused={paused || undefined}>
        <Link href="/offers" className="flex h-full items-center" aria-label={`${offer} your first order with code ${code}. See the offer.`}>
          <span aria-hidden className="offer-line-track flex w-max items-center">
            {Array.from({ length: COPIES }, (_, i) => (
              <span key={i} className="flex shrink-0 items-center whitespace-nowrap font-display text-xs font-extrabold uppercase tracking-[0.1em] md:text-sm">
                <span className="px-5">{offer} your first order</span>
                <span className="rounded-[2px] border border-dashed border-current px-2 py-0.5">Use code {code}</span>
                <span className="px-5">On Riderzpro products</span>
                <span>◆</span>
              </span>
            ))}
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setPaused(!paused)}
          aria-label={paused ? "Move the offer line" : "Stop the offer line"}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center bg-accent motion-reduce:hidden"
        >
          <svg width="11" height="11" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
            {paused ? <path d="M3 1l9 6-9 6z" /> : <path d="M2 1h3.5v12H2zM8.5 1H12v12H8.5z" />}
          </svg>
        </button>
      </div>
    </div>
  );
}
