import "server-only";

import type { ProductCard } from "@contract";
import type { WishlistItem } from "@/components/wishlist/wishlistStore";
import type { ShopItem } from "@/lib/catalog/types";
import { catalogSnapshot } from "@/lib/server/catalog";
import { getWishlist, mergeWishlist } from "@/lib/server/customers";
import { ApiError } from "@/lib/server/http";
import { vendorLineInfo } from "@/lib/server/marketplace";
import { productHref } from "@/lib/store/types";
import { fileHref, vendorProductHref } from "@/lib/vendor/types";
import { allItems, houseProduct, sellerProduct, toCard } from "./catalog";

/** The account's saved products: the website's own list, kept in its form (keyed by product slug). */

/** Product page → the shop card that shows it. A listing's card stands for one product per car. */
function byPage(items: ShopItem[]) {
  const at = new Map<string, { item: ShopItem; car: string | null }>();
  for (const item of items) {
    for (const [car, m] of Object.entries(item.family?.byCar ?? {})) if (!at.has(m.href)) at.set(m.href, { item, car });
    if (!at.has(item.href)) at.set(item.href, { item, car: null });
  }
  return at;
}

/** A product without a card of its own (one size of a listing): its page's facts, as a card. */
async function cardFromPage(href: string, car: string | null): Promise<ProductCard | null> {
  const seller = /^\/sellers\/([^/]+)\/([^/?]+)$/.exec(href);
  const house = /^\/products\/([^/?]+)$/.exec(href);
  if (!seller && !house) return null;
  try {
    const p = seller ? await sellerProduct(seller[1], seller[2], car) : await houseProduct(house![1], car);
    return {
      slug: p.slug, seller: p.seller, lineId: p.lineId, title: p.title, brand: p.brand, price: p.price, mrp: p.mrp, from: p.from,
      image: p.image, buyable: p.buyable, note: p.note, hasOptions: p.hasOptions, fits: p.fits, rating: p.rating,
    };
  } catch (err) {
    if (err instanceof ApiError) return null; // no longer sold
    throw err;
  }
}

export async function savedProducts(customerId: string, car: string | null): Promise<ProductCard[]> {
  const [saved, { items, snap }] = await Promise.all([getWishlist(customerId), allItems()]);
  const at = byPage(items);
  const cards = await Promise.all(
    saved.map((s) => {
      const hit = at.get(s.href);
      return hit ? toCard(hit.item, hit.car ?? car, snap) : cardFromPage(s.href, car);
    }),
  );
  return cards.filter((c) => c !== null);
}

export async function saveProduct(customerId: string, slug: string, seller: string | null): Promise<void> {
  const gone = () => new ApiError(404, "not_found", "This product is no longer available.");
  let entry: Omit<WishlistItem, "savedAt">;
  if (seller) {
    const p = (await vendorLineInfo([slug])).get(slug);
    if (!p || p.seller.slug !== seller) throw gone();
    entry = {
      slug, href: vendorProductHref(seller, slug), title: p.title, brandName: p.brand, price: p.price, mrp: p.mrp > p.price ? p.mrp : null, hasOptions: false,
      ...(p.image ? { image: { kind: "remote", src: fileHref(p.image), alt: p.title.slice(0, 200), fit: "contain", tone: "light" } } : {}),
    };
  } else {
    const d = (await catalogSnapshot()).details.get(slug);
    if (!d) throw gone();
    entry = { slug, href: productHref(slug), title: d.title, brandName: d.brandName, price: d.price, mrp: d.mrp, hasOptions: d.options.length > 0, ...(d.images[0] ? { image: d.images[0] } : {}) };
  }
  await mergeWishlist(customerId, [{ ...entry, title: entry.title.slice(0, 200), brandName: entry.brandName.slice(0, 100), savedAt: Date.now() }]);
}
