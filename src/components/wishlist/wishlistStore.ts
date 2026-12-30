"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { ProductImage } from "@/lib/store/types";

/**
 * "Save for later". The list lives in localStorage; a small snapshot of each product is kept so
 * the wishlist page renders without a catalogue lookup. When a customer is signed in, AccountSync
 * merges it with the list saved in their account and keeps the two in step. The wishlist page overlays the live catalogue on top, so a saved price is only a fallback.
 */
export type WishlistItem = {
  slug: string;
  href: string;
  title: string;
  brandName: string;
  price: number | null;
  mrp: number | null;
  image?: ProductImage;
  hasOptions: boolean;
  savedAt: number;
};

export type WishlistInput = Omit<WishlistItem, "savedAt">;

const KEY = "riderzpro.wishlist.v1";
const MAX = 50;
const EMPTY: WishlistItem[] = [];

let items: WishlistItem[] = EMPTY;
let loaded = false;
/** How many of the oldest items were pushed out by the size limit since the notice was last dismissed. */
let trimmed = 0;
const listeners = new Set<() => void>();

function parse(raw: string | null): WishlistItem[] {
  if (!raw) return EMPTY;
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return EMPTY;
    const list = data
      .filter(
        (x): x is WishlistItem =>
          !!x && typeof x.slug === "string" && typeof x.href === "string" && typeof x.title === "string",
      )
      .slice(0, MAX);
    return list.length ? list : EMPTY;
  } catch {
    return EMPTY;
  }
}

function read(): WishlistItem[] {
  try {
    return parse(window.localStorage.getItem(KEY));
  } catch {
    return EMPTY;
  }
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  items = read();
}

function emit() {
  listeners.forEach((l) => l());
}

function commit(next: WishlistItem[]) {
  items = next.length ? next : EMPTY;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* storage full or blocked — the in-memory list still works for this visit */
  }
  emit();
}

function onStorage(e: StorageEvent) {
  if (e.key !== null && e.key !== KEY) return;
  items = read();
  emit();
}

function subscribe(l: () => void) {
  load();
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(l);
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot() {
  load();
  return items;
}

function getTrimmed() {
  return trimmed;
}

const noopSubscribe = () => () => {};

/* For AccountSync: read, replace and watch the whole list outside React. */
export function wishlistSnapshot(): WishlistItem[] {
  load();
  return items;
}
export function replaceWishlist(next: WishlistItem[]) {
  load();
  commit(next.slice(0, MAX));
}
export const watchWishlist = subscribe;

/* ---- a product waiting for its shopper to sign in ---- */

const WISH_KEY = "riderzpro.wishlist.waiting";
/** Signing in later than this no longer adds it: the shopper has moved on. */
const WISH_KEPT_MS = 30 * 60_000;
let wish: WishlistInput | null = null;

/** A signed-out tap on a heart: remembered in this tab, through the sign-in page and back. */
export function askToSave(item: WishlistInput) {
  wish = { ...item }; // a new object each tap, so the box opens again for the same product
  try {
    window.sessionStorage.setItem(WISH_KEY, JSON.stringify({ item, at: Date.now() }));
  } catch {
    /* storage blocked: it lasts until the page is left */
  }
  emit();
}

/** The product tapped on this page, for the "Sign in to save this" box. */
export const waitingWish = () => wish;

export function cancelWish() {
  wish = null;
  try {
    window.sessionStorage.removeItem(WISH_KEY);
  } catch {
    /* nothing was kept */
  }
  emit();
}

/** Signed in: put the waiting product in the wishlist. */
export function saveWish() {
  let item = wish;
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(WISH_KEY) ?? "null") as { item: WishlistInput; at: number } | null;
    if (!item && kept && Date.now() - kept.at < WISH_KEPT_MS) item = kept.item;
  } catch {
    /* nothing was kept */
  }
  cancelWish();
  load();
  if (item && typeof item.slug === "string" && !items.some((i) => i.slug === item.slug)) commit([{ ...item, savedAt: Date.now() }, ...items].slice(0, MAX));
}

export function useWishlist() {
  const list = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
  const dropped = useSyncExternalStore(subscribe, getTrimmed, () => 0);
  const ready = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  return useMemo(
    () => ({
      items: list,
      count: list.length,
      ready,
      /** Items silently pushed out at the size limit — shown to the shopper rather than dropped quietly. */
      dropped,
      dismissDropped: () => {
        trimmed = 0;
        emit();
      },
      limit: MAX,
      has: (slug: string) => list.some((i) => i.slug === slug),
      toggle: (item: WishlistInput) => {
        load();
        if (items.some((i) => i.slug === item.slug)) {
          commit(items.filter((i) => i.slug !== item.slug));
        } else {
          const next = [{ ...item, savedAt: Date.now() }, ...items];
          if (next.length > MAX) {
            trimmed += next.length - MAX;
          }
          commit(next.slice(0, MAX));
        }
      },
      remove: (slug: string) => {
        load();
        commit(items.filter((i) => i.slug !== slug));
      },
      clear: () => {
        trimmed = 0;
        commit([]);
      },
    }),
    [list, ready, dropped],
  );
}
