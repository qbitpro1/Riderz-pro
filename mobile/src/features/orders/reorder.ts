import type { Cart, Order } from "@contract";
import { api, ApiFailure } from "@/api/client";
import { fromServer } from "@/features/account/sync";
import { useCart } from "@/stores/cart";

/** Puts what can still be bought back in the cart, at today's prices, and says what couldn't come along. */
export async function reorder(o: Order): Promise<{ added: number; text: string }> {
  const items = o.parts.flatMap((p) => p.items);
  const wanted = items.flatMap((i) => (i.lineId ? [{ id: i.lineId, qty: i.qty, install: i.installPrice > 0 }] : []));
  if (!wanted.length) return { added: 0, text: "None of these products are sold any more." };
  try {
    const { cart } = await api<{ cart: Cart }>("/cart", { method: "POST", body: { lines: wanted } });
    const can = fromServer({ ...cart, lines: cart.lines.filter((l) => l.state === "ok") }, []);
    const { setQty, lines } = useCart.getState();
    let added = 0;
    for (const { qty, ...line } of can) if (setQty(line, Math.max(qty, lines.find((l) => l.id === line.id)?.qty ?? 0))) added++;
    const left = items.length - added;
    return { added, text: added === 0 ? "These can't be ordered right now." : left > 0 ? `Added ${added}. ${left} can't be ordered right now.` : "Added to your cart" };
  } catch (err) {
    return { added: 0, text: err instanceof ApiFailure ? err.message : "Something went wrong. Please try again." };
  }
}
