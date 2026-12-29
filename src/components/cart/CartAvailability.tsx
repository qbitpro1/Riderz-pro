"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/vendor/client";
import { useLatest } from "@/lib/client/hooks";
import { rupees } from "@/lib/format";
import { openKey } from "./attempt";
import { useCart } from "./CartContext";
import { useDeliveryUpdate } from "./DeliveryContext";
import type { DeliveryRule } from "@/lib/store/shipping";
import type { CartLine, CartLineCheck } from "@/lib/store/types";

/**
 * UNAVAILABLE ITEMS IN THE CART
 *
 * Asks the server (POST /api/cart/check) whether each line can be ordered right now, whenever the
 * cart's items or quantities change, so "Coming soon", sold-out and short-stock items are marked
 * with a way to fix them before payment instead of the payment being refused. If the check can't
 * be reached nothing is marked: the order still checks everything itself.
 *
 * It also brings today's prices: a line whose price changed since it was added is corrected, with a
 * note, and today's delivery charge, so the total on the page is the total of the order. `refresh`
 * asks again at once.
 */
export function useCartAvailability(lines: CartLine[]) {
  const key = lines.map((l) => `${l.id}\u0000${l.qty}`).join("\n");
  const [checks, setChecks] = useState<Map<string, CartLineCheck>>(new Map());
  const [asked, setAsked] = useState(0);
  /** Line id → the price it had before today's. */
  const [was, setWas] = useState<Record<string, number>>({});
  const { reprice } = useCart();
  const setDelivery = useDeliveryUpdate();
  const current = useLatest(lines);

  useEffect(() => {
    if (!key) return;
    const wanted = key.split("\n").map((row) => {
      const [id, qty] = row.split("\u0000");
      return { id, qty: Number(qty) };
    });
    let alive = true;
    // A short pause so a run of + / − clicks asks once.
    const t = setTimeout(() => {
      api<{ lines: CartLineCheck[]; delivery: DeliveryRule }>("/api/cart/check", { body: { lines: wanted }, once: openKey() })
        .then((r) => {
          if (!alive) return;
          setChecks(new Map(r.lines.map((c) => [c.id, c])));
          const priced = r.lines.flatMap((c) => (c.price === undefined ? [] : [{ id: c.id, price: c.price, install: c.install ?? null }]));
          const moved = current.current.filter((l) => priced.some((p) => p.id === l.id && p.price !== l.price));
          if (moved.length) setWas((w) => ({ ...w, ...Object.fromEntries(moved.map((l) => [l.id, l.price])) }));
          reprice(priced);
          setDelivery(r.delivery);
        })
        .catch(() => {});
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [key, asked, current, reprice, setDelivery]);

  return useMemo(() => {
    const problems = lines.flatMap((l) => {
      const c = checks.get(l.id);
      // A "short" line whose quantity was already lowered to what is left is fine.
      if (!c || c.state === "ok" || (c.state === "short" && c.left !== undefined && l.qty <= c.left)) return [];
      return [c];
    });
    return {
      problem: (id: string) => problems.find((p) => p.id === id) ?? null,
      problems,
      /** "Price changed from ₹900", or null. */
      priceNote: (id: string) => {
        const line = lines.find((l) => l.id === id);
        return line && was[id] !== undefined && was[id] !== line.price ? `Price changed from ${rupees(was[id])}` : null;
      },
      refresh: () => setAsked((n) => n + 1),
    };
  }, [lines, checks, was]);
}

const MESSAGE: Record<Exclude<CartLineCheck["state"], "ok">, string> = {
  coming_soon: "Coming soon: can't be ordered yet",
  sold_out: "Sold out",
  gone: "No longer available",
  short: "",
};

/** The note under an unavailable line, with Remove (or, when some are left, Reduce to N). */
export function LineAvailability({
  check,
  name,
  onRemove,
  onReduce,
}: {
  check: CartLineCheck | null;
  name: string;
  onRemove: () => void;
  onReduce: (qty: number) => void;
}) {
  if (!check || check.state === "ok") return null;
  const left = check.state === "short" ? check.left ?? 0 : 0;
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 text-xs">
      <span className="font-semibold text-danger">{check.state === "short" ? `Only ${left} left` : MESSAGE[check.state]}</span>
      {left > 0 && (
        <button type="button" onClick={() => onReduce(left)} className="inline-flex min-h-11 items-center text-accent underline underline-offset-4">
          Reduce to {left}
        </button>
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${name} from the cart`}
        className="inline-flex min-h-11 items-center text-ash underline underline-offset-4 hover:text-danger"
      >
        Remove
      </button>
    </div>
  );
}

/** "Can't be ordered" count in words, e.g. "2 items in your cart can't be ordered". */
export function unavailableSummary(n: number): string {
  return n === 1 ? "1 item in your cart can't be ordered right now." : `${n} items in your cart can't be ordered right now.`;
}
