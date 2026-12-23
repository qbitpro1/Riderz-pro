import type { ShopItem } from "@/lib/catalog/types";

/** Lists this visit has fetched, so Back shows a long list at once, before it is asked for again. */
const fetched = new Map<string, ShopItem[]>();

export const fetchedList = (list: string): ShopItem[] | null => fetched.get(list) ?? null;

/** Every product of a listing. The browser's own copy is used while the server says it is current. */
export async function fetchWholeList(list: string): Promise<ShopItem[]> {
  const res = await fetch(`/api/catalog/list?list=${encodeURIComponent(list)}`, { cache: "no-cache" });
  if (!res.ok) throw new Error(`list ${res.status}`);
  const { items } = (await res.json()) as { items: ShopItem[] };
  fetched.set(list, items);
  return items;
}

/* ---------------------------------------------------------------- Back */

/** How far a listing was opened and scrolled, kept with its entry in the browser's history. */
type Place = { list: string; shown: number; y: number | null };
const KEY = "riderzproListing";

/**
 * Next.js clears notes in history.state when it has to ask the server for the page again (Back after a
 * reload), so they are also kept by the entry's own key, where the browser gives one.
 */
const entryKey = () => {
  const key = (window as { navigation?: { currentEntry?: { key?: string } | null } }).navigation?.currentEntry?.key;
  return key ? `${KEY}.${key}` : null;
};

export function readPlace(list: string): Place | null {
  let p = (window.history.state as Record<string, unknown> | null)?.[KEY] as Place | undefined;
  try {
    const key = entryKey();
    if (!p && key) p = JSON.parse(sessionStorage.getItem(key) ?? "null") ?? undefined;
  } catch {
    /* storage blocked */
  }
  return p?.list === list ? p : null;
}

/** Next.js keeps its own notes in history.state; they stay as they are, and it isn't told (`__NA`). */
export function writePlace(place: Place) {
  window.history.replaceState({ ...window.history.state, [KEY]: place }, "");
  try {
    const key = entryKey();
    if (key) sessionStorage.setItem(key, JSON.stringify(place));
  } catch {
    /* storage blocked or full */
  }
}
