import type { Cart, ProductCard } from "@contract";
import { useEffect } from "react";
import { AppState } from "react-native";
import { api } from "@/api/client";
import { MAX_LINES, toRequest, useCart, type SavedLine } from "@/stores/cart";
import { useSession } from "@/stores/session";
import { useShopper } from "@/stores/shopper";

/** The server's cart line, as the phone keeps it. A line no longer sold keeps the name we knew it by. */
export function fromServer(cart: Cart, had: SavedLine[]): SavedLine[] {
  return cart.lines.map((l) => {
    const old = had.find((x) => x.id === l.id);
    const gone = l.state === "gone";
    return {
      id: l.id,
      slug: l.slug,
      seller: l.seller ?? (gone ? (old?.seller ?? null) : null),
      title: gone ? (old?.title ?? l.title) : l.title,
      variant: l.variant ?? old?.variant ?? null,
      image: l.image ?? old?.image ?? null,
      price: l.price ?? old?.price ?? 0,
      qty: l.qty,
      install: l.install !== null,
    };
  });
}

/** Two carts become one: everything from both, and the larger number where a product is in each (the website's rule). */
export function mergeCarts(account: SavedLine[], phone: SavedLine[]): SavedLine[] {
  const all = new Map(account.map((l) => [l.id, l]));
  for (const l of phone) {
    const had = all.get(l.id);
    all.set(l.id, had ? { ...had, qty: Math.max(had.qty, l.qty), install: had.install || l.install } : l);
  }
  return [...all.values()].slice(0, MAX_LINES);
}

const signedIn = () => useSession.getState().session !== null;

async function push(): Promise<void> {
  const sent = useCart.getState().lines;
  await api("/me/cart", { method: "PUT", body: { lines: toRequest(sent) } });
  // Another tap while this was on its way still has to go.
  if (useCart.getState().lines === sent) useCart.getState().saved();
}

async function pull(): Promise<void> {
  const before = useCart.getState();
  const { cart } = await api<{ cart: Cart }>("/me/cart");
  const now = useCart.getState();
  if (now.lines === before.lines && !now.unsaved) now.replace(fromServer(cart, now.lines));
}

let running: Promise<void> | null = null;
/** Sends what changed here, or fetches what changed on the website. A failure is tried again at the next change or visit. */
export function syncCart(): Promise<void> {
  if (!signedIn()) return Promise.resolve();
  if (running) return running;
  // First the two carts become one. Until that has worked, copying either way would lose something.
  const step = !useSession.getState().session?.joined ? joinAccount() : useCart.getState().unsaved ? push() : pull();
  running = step.then(
    () => true,
    () => false,
  ).then((ok) => {
    running = null;
    // Something was tapped while this was on its way. After a failure the next change or visit tries again.
    if (ok && useCart.getState().unsaved) return syncCart();
  });
  return running;
}

/** Once after signing in: the phone's cart, saved products and car join the account's. */
async function joinAccount(): Promise<void> {
  const { token } = useSession.getState().session!;
  const { cart } = await api<{ cart: Cart }>("/me/cart");
  const phone = useCart.getState().lines;
  useCart.setState({ lines: mergeCarts(fromServer(cart, phone), phone), unsaved: true });
  useSession.getState().markJoined(token);
  await push();

  const { car, setCar, wishes, setWishes } = useShopper.getState();
  const theirs = useSession.getState().session?.customer.car;
  if (car) {
    const { brandSlug, modelSlug, variant, year, label } = car;
    await api("/me/car", { method: "PUT", body: { car: { brandSlug, modelSlug, variant, year, label } } }).catch(() => {});
  } else if (theirs) {
    // "2023 Mahindra Thar" → "Thar". Only for show; the slug is what counts.
    setCar({ ...theirs, model: theirs.label.replace(/^\d{4}\s+\S+\s+/, "") || theirs.label });
  }
  for (const w of [...wishes].reverse()) await saveWish(w, true);
  const { products } = await api<{ products: ProductCard[] }>("/me/wishlist");
  setWishes(products);
}

export async function saveWish(p: ProductCard, on: boolean): Promise<void> {
  if (!signedIn()) return;
  const send = on
    ? api("/me/wishlist", { method: "PUT", body: { slug: p.slug, seller: p.seller?.slug ?? null } })
    : api(`/me/wishlist?slug=${encodeURIComponent(p.slug)}`, { method: "DELETE" });
  await send.catch(() => {});
}

const WAIT_MS = 1500;

/** Keeps the cart in step with the account while the app is open. Lives once, at the top of the app. */
export function useAccountSync(): void {
  const token = useSession((s) => s.session?.token);
  useEffect(() => {
    if (!token) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void syncCart();
    const stop = useCart.subscribe((s, before) => {
      if (s.lines === before.lines || !s.unsaved) return;
      clearTimeout(timer);
      timer = setTimeout(() => void syncCart(), WAIT_MS);
    });
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") void syncCart();
    });
    return () => {
      clearTimeout(timer);
      stop();
      app.remove();
    };
  }, [token]);
}
