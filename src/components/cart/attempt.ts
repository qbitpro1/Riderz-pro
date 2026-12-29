"use client";

import { api, ApiFailure } from "@/lib/vendor/client";
import type { OnlinePaymentStart } from "@/lib/payments/types";

/**
 * ONE PRESS OF "PLACE ORDER" ON THE WEBSITE (the server's side is src/lib/server/order-once.ts, the app's
 * the same in mobile/src/features/checkout/place.ts)
 *
 * The press gets a key, which is written down before anything is sent. While we don't know how it ended, or
 * it is waiting for its payment, the same press sends the same key and gets the same order. A press with
 * another cart, address or way to pay first gives the earlier one up, so it holds no stock and no coupon.
 *
 * Only the key and a fingerprint of what was asked are stored, never the address.
 */
type Attempt = { key: string; print: string; at: number };
const KEY = "riderzpro.checkout-attempt";
/** Longer than any unpaid order is held; after that the key says nothing any more. */
const KEEP_MS = 6 * 60 * 60 * 1000;

let memory: Attempt | null = null;

function read(): Attempt | null {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) ?? "null") as Attempt | null;
    if (a && typeof a.key === "string" && typeof a.print === "string" && Date.now() - a.at < KEEP_MS) return a;
    return null;
  } catch {
    return memory; // storage blocked: this page still remembers
  }
}

function write(a: Attempt | null) {
  memory = a;
  try {
    if (a) localStorage.setItem(KEY, JSON.stringify(a));
    else localStorage.removeItem(KEY);
  } catch {
    /* memory has it */
  }
}

export const forgetAttempt = () => write(null);
/** The key of an order this browser may still have open: sent with cart and coupon checks, so its own pieces and coupon count as theirs. */
export const openKey = (): string | undefined => read()?.key;

function newKey(): string {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/[+/=]/g, (c) => (c === "+" ? "-" : c === "/" ? "_" : ""));
}

/** Tells two requests apart (FNV-1a, twice). The server compares the real thing. */
function fingerprint(body: unknown): string {
  const s = JSON.stringify(body);
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ s.charCodeAt(s.length - 1 - i), 0x85ebca6b);
  }
  return `${s.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}

export type OrderAnswer = { order: { number: string; total: number }; payment: OnlinePaymentStart | null; paid: boolean; /** To be paid by UPI on the order's own page. */ upi?: true };
type Known = { number: string; total: number; status: string; paid: boolean; cod: boolean; upi?: true };

/** Codes after which the same press may still turn into an order. Any other refusal ends it. */
const STILL_OPEN = new Set(["in_progress", "rate_limited", "bad_response", "signed_out"]);

/**
 * Sends the press. Answers with its order, or with an earlier one that turned out to be placed after all
 * (`earlier`). Throws ApiFailure for a refusal, and anything else when no answer came: pressing again is safe.
 */
export async function sendOrder(body: Record<string, unknown>): Promise<OrderAnswer & { earlier?: true; cod?: boolean }> {
  const print = fingerprint(body);
  const before = read();
  let key = newKey();
  if (before?.print === print) key = before.key;
  else if (before) {
    const { order } = await api<{ order: Known | null }>("/api/orders", { method: "DELETE", once: before.key });
    write(null);
    if (order && order.status !== "cancelled") return { order, payment: null, paid: order.paid, cod: order.cod, upi: order.upi, earlier: true };
  }
  write({ key, print, at: Date.now() });
  try {
    return await api<OrderAnswer>("/api/orders", { body, once: key });
  } catch (err) {
    if (err instanceof ApiFailure && err.status < 500 && !STILL_OPEN.has(err.code)) write(null);
    throw err;
  }
}
