import type { ProductCard as Product } from "@contract";
import { useRouter } from "expo-router";
import { useCallback } from "react";
import { useWarmProduct } from "@/api/queries";
import { saveWish } from "@/features/account/sync";
import { haptic } from "@/lib/haptics";
import { lineFromCard, MAX_LINES, useCart } from "@/stores/cart";
import { useCarSlug, useShopper } from "@/stores/shopper";
import { useToast } from "@/ui";

/** The card a shopper tapped, so the product page opens with its title, price and photo already there. */
let tapped: Product | null = null;
export const tappedCard = (slug: string, seller: string | null): Product | null => (tapped && tapped.slug === slug && (tapped.seller?.slug ?? null) === seller ? tapped : null);

/** What every product card can do, wherever it is shown. */
export function useCardActions() {
  const router = useRouter();
  const toast = useToast();
  const setQty = useCart((s) => s.setQty);
  const warm = useWarmProduct(useCarSlug());

  const onOpen = useCallback(
    (p: Product) => {
      tapped = p;
      router.push({ pathname: "/product/[slug]", params: { slug: p.slug, ...(p.seller ? { seller: p.seller.slug } : {}) } });
    },
    [router],
  );
  const onQty = useCallback(
    (p: Product, qty: number) => {
      if (!setQty(lineFromCard(p), qty)) toast(`Your cart is full. It holds ${MAX_LINES} different products.`);
    },
    [setQty, toast],
  );
  return { onOpen, onQty, onTouch: warm };
}

/** Saves a product for later, or takes it off the list again. */
export function useWishToggle() {
  const toast = useToast();
  const toggle = useShopper((s) => s.toggleWish);
  return useCallback(
    (p: Product) => {
      haptic.tap();
      const flip = () => {
        const on = toggle(p);
        void saveWish(p, on);
        return on;
      };
      const saved = flip();
      toast(saved ? "Saved to your wishlist" : "Removed from your wishlist", { label: "Undo", onPress: () => void flip() });
    },
    [toast, toggle],
  );
}
