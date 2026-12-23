import { keepPreviousData, QueryClient, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AppConfig, Cart, CartRequestLine, Category, HomeSection, ProductCard, ProductDetail, ProductList, Vehicle } from "@contract";
import { api, ApiFailure } from "./client";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: MINUTE,
      gcTime: 7 * DAY,
      // An answer the server refused won't change by asking again; a lost connection may.
      retry: (failures, err) => !(err instanceof ApiFailure && err.kind === "refused") && failures < 2,
    },
  },
});

/** Kept on the phone, so the app opens with the last home screen instead of an empty one. */
export const KEPT = new Set(["config", "home", "categories", "vehicles"]);

export const useConfig = () => useQuery({ queryKey: ["config"], queryFn: ({ signal }) => api<{ config: AppConfig }>("/config", { signal }), select: (d) => d.config });

export const useHome = (car: string | null) =>
  useQuery({
    queryKey: ["home", car],
    queryFn: ({ signal }) => api<{ sections: HomeSection[] }>(`/home${car ? `?car=${car}` : ""}`, { signal }),
    select: (d) => d.sections,
    placeholderData: keepPreviousData,
  });

export const useCategories = () => useQuery({ queryKey: ["categories"], queryFn: ({ signal }) => api<{ categories: Category[] }>("/categories", { signal }), select: (d) => d.categories });

export const useVehicles = () =>
  useQuery({ queryKey: ["vehicles"], queryFn: ({ signal }) => api<{ vehicles: Vehicle[] }>("/vehicles", { signal }), select: (d) => d.vehicles, staleTime: DAY });

/* ------------------------------------------------------------------ lists */

export type Filters = {
  q?: string;
  category?: string;
  group?: string;
  brand?: string[];
  stock?: "in-stock";
  max?: number;
  /** Only parts that fit this car. */
  fits?: string;
  sort?: string;
  /** Shown and priced for this car, whether or not the list is limited to it. */
  car?: string;
};

export function listPath(f: Filters, cursor: string | null): string {
  const p: [string, string][] = [];
  const add = (k: string, v: string | number | undefined) => v !== undefined && v !== "" && p.push([k, String(v)]);
  add("q", f.q?.trim());
  add("category", f.category);
  add("group", f.group);
  add("brand", f.brand?.join(","));
  add("stock", f.stock);
  add("max", f.max);
  add("fits", f.fits);
  add("sort", f.sort);
  add("car", f.car);
  add("cursor", cursor ?? undefined);
  return `/products${p.length ? `?${p.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}` : ""}`;
}

export const useProducts = (f: Filters, enabled = true) =>
  useInfiniteQuery({
    queryKey: ["products", f],
    queryFn: ({ pageParam, signal }) => api<ProductList>(listPath(f, pageParam), { signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next,
    enabled,
    // Another filter or letter keeps the old results in place until the new ones arrive.
    placeholderData: keepPreviousData,
    gcTime: 10 * MINUTE,
  });

/* ---------------------------------------------------------------- product */

export const productPath = (slug: string, seller: string | null, car: string | null) =>
  `${seller ? `/sellers/${seller}` : ""}/products/${slug}${car ? `?car=${car}` : ""}`;

const productKey = (slug: string, seller: string | null, car: string | null) => ["product", seller, slug, car];

export const useProduct = (slug: string, seller: string | null, car: string | null) =>
  useQuery({
    queryKey: productKey(slug, seller, car),
    queryFn: ({ signal }) => api<{ product: ProductDetail }>(productPath(slug, seller, car), { signal }),
    select: (d) => d.product,
    // Another colour or car on the same page: the old one stays until the new one is here.
    placeholderData: keepPreviousData,
    gcTime: 30 * MINUTE,
  });

/** Starts loading a product when a finger lands on its card, a moment before the page opens. */
export function useWarmProduct(car: string | null): (p: Pick<ProductCard, "slug" | "seller">) => void {
  const client = useQueryClient();
  return (p) => {
    const seller = p.seller?.slug ?? null;
    client
      .prefetchQuery({ queryKey: productKey(p.slug, seller, car), queryFn: ({ signal }) => api<{ product: ProductDetail }>(productPath(p.slug, seller, car), { signal }) })
      .catch(() => {});
  };
}

/** The cart as the server prices it now. */
/** `held`: the key of the shopper's own unpaid order, if there is one (features/checkout/held.ts). */
export const useCartPrices = (lines: CartRequestLine[], held?: string) =>
  useQuery({
    queryKey: ["cart", lines, held ?? null],
    queryFn: ({ signal }) => api<{ cart: Cart }>("/cart", { method: "POST", body: { lines }, signal, once: held }),
    select: (d) => d.cart,
    enabled: lines.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    gcTime: 5 * MINUTE,
  });
