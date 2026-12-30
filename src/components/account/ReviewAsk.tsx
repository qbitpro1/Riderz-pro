"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/vendor/client";
import { useAccount } from "./AccountContext";
import type { ReviewAskView } from "@/lib/server/review-asks";

const LATER = "riderzpro.review.later";
const LATER_MS = 3 * 24 * 60 * 60_000;
/** "Not now" holds for three days, for that order. */
function putOff(number: string): boolean {
  try {
    const v = JSON.parse(localStorage.getItem(LATER) ?? "null") as { number: string; at: number } | null;
    return v?.number === number && Date.now() - v.at < LATER_MS;
  } catch {
    return false;
  }
}

/** "How was your order?" for a signed-in customer whose order has arrived. A star opens the review with it filled in. */
export function ReviewAsk({ className = "" }: { className?: string }) {
  const { customer } = useAccount();
  const id = customer?.id;
  const [ask, setAsk] = useState<ReviewAskView | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    api<{ ask: ReviewAskView | null }>("/api/account/reviews").then(
      (r) => live && setAsk(r.ask && !putOff(r.ask.number) ? r.ask : null),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [id]);
  if (!id || !ask) return null;

  const later = () => {
    try {
      localStorage.setItem(LATER, JSON.stringify({ number: ask.number, at: Date.now() }));
    } catch {
      /* then only for this page */
    }
    setAsk(null);
  };
  return (
    <section aria-label="Rate your order" className={className}>
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between md:p-5">
        <div className="min-w-0">
          <p className="font-display text-lg font-extrabold">How was your order?</p>
          <p className="mt-0.5 truncate text-sm text-ash">
            {ask.title}
            {ask.more > 0 ? ` and ${ask.more} more` : ""} · {ask.number}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <ul className="flex">
            {[1, 2, 3, 4, 5].map((n) => (
              <li key={n}>
                <Link href={`/account/orders/${ask.number}?stars=${n}#review`} aria-label={`${n} star${n === 1 ? "" : "s"}`} className="grid h-11 w-10 place-items-center text-2xl text-dim transition-colors hover:text-gold">
                  ★
                </Link>
              </li>
            ))}
          </ul>
          <button type="button" onClick={later} className="min-h-11 text-sm text-ash underline underline-offset-4 hover:text-chalk">
            Not now
          </button>
        </div>
      </div>
    </section>
  );
}
