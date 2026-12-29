"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { readStored } from "@/lib/storage";
import { api } from "@/lib/vendor/client";
import { SIGNED_OUT_EVENT, useAccount } from "@/components/account/AccountContext";
import type { CartLine } from "@/lib/store/types";
import { CartDrawer } from "./CartDrawer";

export type { CartLine };

type CartState = {
  lines: CartLine[];
  count: number;
  subtotal: number;
  installTotal: number;
  /** Adds `qty` of a line (merging with the same `id`) and opens the cart drawer unless `opts.open` is false. */
  add: (line: Omit<CartLine, "qty">, qty?: number, opts?: { open?: boolean }) => void;
  setQty: (id: string, qty: number) => void;
  remove: (id: string) => void;
  /** Corrects lines whose price changed in the shop since they were added. */
  reprice: (now: { id: string; price: number; install: number | null }[]) => void;
  /** Takes out what was ordered, leaving anything added since. */
  take: (ordered: { id: string; qty: number }[]) => void;
  clear: () => void;
  ready: boolean;
  /** The cart saved in the account has joined this one, so what is taken out now stays out. */
  synced: boolean;
  drawerOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
};

export const CART_KEY = "riderzpro.cart.v1";
const KEY = CART_KEY;
/** The most of one line the cart — and the checkout endpoint — accepts. */
export const MAX_QTY = 99;

const CartCtx = createContext<CartState | null>(null);

/**
 * Repairs lines saved by older versions: they have no `id` (the slug was the
 * key, so `id = slug`) and early ones have no `href`; every product now
 * lives at `/products/{slug}`.
 */
function repair(line: CartLine): CartLine {
  const id = line.id || line.slug;
  if (line.href) return line.id ? line : { ...line, id };
  return { ...line, id, href: `/products/${line.slug}` };
}

/** Reads stored lines, repairing old ones and dropping any that could corrupt the totals. */
function parseLines(raw: string | null): CartLine[] | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const out: CartLine[] = [];
    for (const x of parsed as Partial<CartLine>[]) {
      if (!x || typeof x !== "object" || typeof x.slug !== "string" || !x.slug) continue;
      if (typeof x.price !== "number" || !Number.isFinite(x.price) || x.price < 0) continue;
      if (typeof x.qty !== "number" || !Number.isFinite(x.qty) || x.qty < 1) continue;
      if (x.id !== undefined && (typeof x.id !== "string" || !x.id)) continue;
      if (x.install !== undefined && (typeof x.install !== "number" || !Number.isFinite(x.install) || x.install < 0)) continue;
      const line = repair(x as CartLine);
      if (typeof line.name !== "string") continue;
      out.push({ ...line, qty: Math.min(MAX_QTY, Math.floor(x.qty)) });
    }
    return out;
  } catch {
    return null;
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Load the saved cart once in the browser. It can't be read during render: the server has no
  // storage, and the first client render must match the server HTML. One extra render, by design.
  useEffect(() => {
    try {
      const stored = parseLines(readStored(KEY));
      // Setting state in this effect is deliberate: hydrating from browser storage (see above).
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrating from browser storage (see above)
      if (stored) setLines(stored);
    } catch {
      // A corrupt or unavailable store should never block the page.
    }
    setReady(true);
  }, []);

  // Another tab changed the cart: follow it, so two open tabs never overwrite each other with stale lines.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== KEY) return;
      setLines(parseLines(e.newValue) ?? []);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(lines));
    } catch {
      /* storage full or blocked — cart simply doesn't persist */
    }
  }, [lines, ready]);

  // Signed in: the cart is also saved to the account (GET/PUT /api/account/cart), so it follows the
  // customer to other devices. On first sync this browser's lines are merged into the saved ones.
  const { customer, ready: accountReady } = useAccount();
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  useEffect(() => {
    if (!ready || !accountReady || !customer || syncedFor === customer.id) return;
    let alive = true;
    const id = customer.id;
    api<{ lines: CartLine[] }>("/api/account/cart")
      .then((r) => {
        if (!alive) return;
        const saved = parseLines(JSON.stringify(r.lines)) ?? [];
        setLines((local) => {
          const merged = new Map(saved.map((l) => [l.id, l]));
          for (const l of local) {
            const s = merged.get(l.id);
            merged.set(l.id, s ? { ...l, qty: Math.max(s.qty, l.qty) } : l);
          }
          return [...merged.values()].slice(0, 50);
        });
        setSyncedFor(id);
      })
      .catch(() => {
        /* accounts unavailable: the browser cart still works */
      });
    return () => {
      alive = false;
    };
  }, [ready, accountReady, customer, syncedFor]);

  useEffect(() => {
    if (!syncedFor || customer?.id !== syncedFor) return;
    const t = setTimeout(() => {
      api("/api/account/cart", { method: "PUT", body: { lines: lines.slice(0, 50) } }).catch(() => {});
    }, 500);
    return () => clearTimeout(t);
  }, [lines, syncedFor, customer]);

  useEffect(() => {
    const onSignedOut = () => {
      setSyncedFor(null);
      setLines([]);
    };
    window.addEventListener(SIGNED_OUT_EVENT, onSignedOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, onSignedOut);
  }, []);

  const openCart = useCallback(() => setDrawerOpen(true), []);
  const closeCart = useCallback(() => setDrawerOpen(false), []);

  const add = useCallback((line: Omit<CartLine, "qty">, qty = 1, opts?: { open?: boolean }) => {
    setLines((prev) => {
      const found = prev.find((l) => l.id === line.id);
      if (found) {
        // Same product and options: the quantity grows. The product page says which installation was
        // picked now; a card doesn't ask, so the line keeps the choice it has.
        const choice = "install" in line ? { install: line.install } : {};
        return prev.map((l) => (l.id === line.id ? { ...l, ...choice, qty: Math.min(MAX_QTY, l.qty + qty) } : l));
      }
      return [...prev, { ...line, qty: Math.min(MAX_QTY, qty) }];
    });
    if (opts?.open !== false) setDrawerOpen(true);
  }, []);

  const setQty = useCallback((id: string, qty: number) => {
    setLines((prev) =>
      qty <= 0
        ? prev.filter((l) => l.id !== id)
        : prev.map((l) => (l.id === id ? { ...l, qty: Math.min(MAX_QTY, qty) } : l)),
    );
  }, []);

  const remove = useCallback((id: string) => {
    setLines((prev) => prev.filter((l) => l.id !== id));
  }, []);

  const reprice = useCallback((now: { id: string; price: number; install: number | null }[]) => {
    const by = new Map(now.map((n) => [n.id, n]));
    setLines((prev) =>
      prev.map((l) => {
        const n = by.get(l.id);
        if (!n) return l;
        // Installation stays as the shopper chose it, at today's price.
        const install = l.install === undefined ? undefined : (n.install ?? undefined);
        return n.price === l.price && install === l.install ? l : { ...l, price: n.price, install };
      }),
    );
  }, []);

  const take = useCallback((ordered: { id: string; qty: number }[]) => {
    const by = new Map(ordered.map((o) => [o.id, o.qty]));
    setLines((prev) => prev.map((l) => ({ ...l, qty: l.qty - (by.get(l.id) ?? 0) })).filter((l) => l.qty > 0));
  }, []);

  const clear = useCallback(() => setLines([]), []);
  const synced = ready && syncedFor !== null && syncedFor === customer?.id;

  const value = useMemo<CartState>(() => {
    const count = lines.reduce((n, l) => n + l.qty, 0);
    const subtotal = lines.reduce((n, l) => n + l.price * l.qty, 0);
    const installTotal = lines.reduce((n, l) => n + (l.install ?? 0) * l.qty, 0);
    return {
      lines,
      count,
      subtotal,
      installTotal,
      add,
      setQty,
      remove,
      reprice,
      take,
      clear,
      ready,
      synced,
      drawerOpen,
      openCart,
      closeCart,
    };
  }, [lines, add, setQty, remove, reprice, take, clear, ready, synced, drawerOpen, openCart, closeCart]);

  return (
    <CartCtx.Provider value={value}>
      {children}
      {drawerOpen && <CartDrawer />}
    </CartCtx.Provider>
  );
}

export function useCart(): CartState {
  const ctx = useContext(CartCtx);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
