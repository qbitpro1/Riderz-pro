import type { ProductCard } from "@contract";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { savedOnPhone } from "./saved";

/** "What do you drive?" The website's own shape, so it can be shared with the account after signing in. */
export type MyCar = { brandSlug: string; modelSlug: string; variant: string; year: number; label: string; model: string };

const RECENT = 12;
const SEARCHES = 8;
const WISHES = 50;

const keyOf = (p: Pick<ProductCard, "slug" | "seller">) => `${p.seller?.slug ?? ""}/${p.slug}`;

type ShopperState = {
  car: MyCar | null;
  /** Last opened first. */
  recent: ProductCard[];
  searches: string[];
  wishes: ProductCard[];
  setCar: (car: MyCar | null) => void;
  saw: (p: ProductCard) => void;
  searched: (q: string) => void;
  clearSearches: () => void;
  /** Saves it, or takes it off the list. True when it is saved now. */
  toggleWish: (p: ProductCard) => boolean;
  setWishes: (list: ProductCard[]) => void;
};

export const useShopper = create<ShopperState>()(
  persist(
    (set, get) => ({
      car: null,
      recent: [],
      searches: [],
      wishes: [],
      setCar: (car) => set({ car }),
      saw: (p) => set({ recent: [p, ...get().recent.filter((r) => keyOf(r) !== keyOf(p))].slice(0, RECENT) }),
      searched: (q) => {
        const text = q.trim().replace(/\s+/g, " ").slice(0, 60);
        if (text.length < 2) return;
        set({ searches: [text, ...get().searches.filter((s) => s.toLowerCase() !== text.toLowerCase())].slice(0, SEARCHES) });
      },
      clearSearches: () => set({ searches: [] }),
      toggleWish: (p) => {
        const had = get().wishes.some((w) => keyOf(w) === keyOf(p));
        set({ wishes: had ? get().wishes.filter((w) => keyOf(w) !== keyOf(p)) : [p, ...get().wishes].slice(0, WISHES) });
        return !had;
      },
      setWishes: (wishes) => set({ wishes: wishes.slice(0, WISHES) }),
    }),
    { name: "shopper", version: 1, storage: savedOnPhone(), partialize: ({ car, recent, searches, wishes }) => ({ car, recent, searches, wishes }) },
  ),
);

export const useCarSlug = (): string | null => useShopper((s) => s.car?.modelSlug ?? null);
export const useWished = (p: Pick<ProductCard, "slug" | "seller">): boolean => useShopper((s) => s.wishes.some((w) => keyOf(w) === keyOf(p)));
export const productKey = keyOf;
