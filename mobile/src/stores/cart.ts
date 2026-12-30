import type { AppImage, CartRequestLine, ProductCard, SellerRef } from "@contract";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { count } from "@/lib/report";
import { savedOnPhone } from "./saved";

export const MAX_QTY = 99;
export const MAX_LINES = 50;

/** What the phone remembers about a line, so the cart shows at once. The server's price always wins. */
export type SavedLine = {
  id: string;
  slug: string;
  seller: SellerRef | null;
  title: string;
  variant: string | null;
  image: AppImage | null;
  price: number;
  qty: number;
  install: boolean;
};

/** `install` is left out where nobody was asked, such as on a card: the line keeps the choice it has. */
type NewLine = Omit<SavedLine, "qty" | "install"> & { install?: boolean };

type CartState = {
  /** In the order they were added. */
  lines: SavedLine[];
  /** Changed here and not yet saved to the account. */
  unsaved: boolean;
  /** Adds the line, changes how many, or takes it out at 0. False when the cart is full. */
  setQty: (line: NewLine, qty: number) => boolean;
  remove: (id: string) => void;
  /** Puts a removed line back where it was. */
  restore: (line: SavedLine, index: number) => void;
  /** Everything fitted by the shopper: where Riderzpro doesn't install. */
  withoutInstall: () => void;
  /** Takes out what was ordered, leaving anything added since. */
  take: (ordered: { id: string; qty: number }[]) => void;
  clear: () => void;
  /** The account's cart, as the server gave it. */
  replace: (lines: SavedLine[]) => void;
  saved: () => void;
};

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      unsaved: false,
      setQty: (line, qty) => {
        const n = Math.max(0, Math.min(MAX_QTY, Math.floor(qty)));
        const { lines } = get();
        const at = lines.findIndex((l) => l.id === line.id);
        if (at === -1) {
          if (n === 0) return true;
          if (lines.length >= MAX_LINES) return false;
          set({ unsaved: true, lines: [...lines, { ...line, install: line.install ?? false, qty: n }] });
          count("add");
        } else {
          set({ unsaved: true, lines: n === 0 ? lines.filter((l) => l.id !== line.id) : lines.map((l) => (l.id === line.id ? { ...l, ...line, install: line.install ?? l.install, qty: n } : l)) });
        }
        return true;
      },
      remove: (id) => set({ unsaved: true, lines: get().lines.filter((l) => l.id !== id) }),
      restore: (line, index) => {
        const lines = get().lines.filter((l) => l.id !== line.id);
        set({ unsaved: true, lines: [...lines.slice(0, index), line, ...lines.slice(index)] });
      },
      withoutInstall: () => set({ unsaved: true, lines: get().lines.map((l) => (l.install ? { ...l, install: false } : l)) }),
      take: (ordered) => {
        const by = new Map(ordered.map((o) => [o.id, o.qty]));
        set({ unsaved: true, lines: get().lines.map((l) => ({ ...l, qty: l.qty - (by.get(l.id) ?? 0) })).filter((l) => l.qty > 0) });
      },
      clear: () => set({ lines: [], unsaved: true }),
      replace: (lines) => set({ lines, unsaved: false }),
      saved: () => set({ unsaved: false }),
    }),
    { name: "cart", version: 1, storage: savedOnPhone(), partialize: ({ lines, unsaved }) => ({ lines, unsaved }) },
  ),
);

/** How many of one line are in the cart. A card listens only to its own line, so the others stay still. */
export const useQty = (id: string): number => useCart((s) => s.lines.find((l) => l.id === id)?.qty ?? 0);

export const countOf = (lines: SavedLine[]): number => lines.reduce((n, l) => n + l.qty, 0);
export const roughTotal = (lines: SavedLine[]): number => lines.reduce((n, l) => n + l.price * l.qty, 0);
export const toRequest = (lines: SavedLine[]): CartRequestLine[] => lines.map((l) => ({ id: l.id, qty: l.qty, ...(l.install ? { install: true } : {}) }));

export const lineFromCard = (p: ProductCard): NewLine => ({ id: p.lineId, slug: p.slug, seller: p.seller, title: p.title, variant: null, image: p.image, price: p.price ?? 0 });

/** The website's own name for a product with its choices (cartLineId in src/lib/store/types.ts there). */
export function lineId(base: string, choices: Record<string, string>): string {
  const picked = Object.keys(choices)
    .sort()
    .map((k) => `${k}=${choices[k]}`)
    .join("&");
  return picked ? `${base}?${picked}` : base;
}
