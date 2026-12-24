import type { Cart } from "@contract";
import { useEffect, useState } from "react";
import { useCartPrices } from "@/api/queries";
import { useHeldKey } from "@/features/checkout/held";
import { roughTotal, toRequest, useCart, type SavedLine } from "@/stores/cart";

const WAIT_MS = 350;

const same = (cart: Cart, lines: SavedLine[]) => cart.lines.length === lines.length && lines.every((l, i) => cart.lines[i]!.id === l.id && cart.lines[i]!.qty === l.qty);

/**
 * The cart now, and the server's view of it. Taps show at once from the phone; the server is asked a moment
 * after the last one, and its prices take over when they are about this very cart.
 */
export function usePricedCart() {
  const lines = useCart((s) => s.lines);
  const [asked, setAsked] = useState(lines);
  useEffect(() => {
    const t = setTimeout(() => setAsked(lines), WAIT_MS);
    return () => clearTimeout(t);
  }, [lines]);
  const prices = useCartPrices(toRequest(asked), useHeldKey());
  // While a new answer is on its way the last one is still here. It is about this cart only if installation is the same too.
  const old = prices.isPlaceholderData || asked.some((l, i) => l.install !== lines[i]?.install);
  const priced = prices.data && !old && same(prices.data, lines) ? prices.data : null;
  return { lines, priced, /** The last answer, for each line's note while a new one is on its way. */ last: prices.data ?? null, items: priced?.totals.items ?? roughTotal(lines), error: prices.error, retry: prices.refetch, checking: prices.isFetching };
}
