import { DEPARTMENT_BY_SLUG } from "@/lib/data/taxonomy";
import { search, type Doc, type Found } from "@/lib/search/engine";
import { SEARCH_SUGGESTIONS } from "@/lib/search/match";
import type { ShopItem } from "./types";

/** The product search of the website's shop and the buyer app. How it reads a search: lib/search/engine. */

export const docOf = (i: ShopItem): Doc => {
  const d = DEPARTMENT_BY_SLUG[i.category];
  return {
    title: i.title,
    main: `${i.title} ${i.code ?? ""} ${i.sub}`,
    shelf: `${i.brandName} ${d?.name ?? ""} ${d?.groups.find((g) => g.slug === i.group)?.name ?? ""}`,
    text: i.keywords,
    type: i.sub,
    code: i.code,
    price: i.buyable ? i.price : null,
    fitment: i.fitment,
    buyable: i.buyable,
  };
};

export const searchItems = <T extends ShopItem>(items: T[], q: string): Found<T> => search(items, q, docOf);

/** The suggested searches that lead to something a shopper can buy today. */
export const suggestionsFor = (items: ShopItem[]): string[] => SEARCH_SUGGESTIONS.filter((q) => searchItems(items, q).items.some((i) => i.buyable));
