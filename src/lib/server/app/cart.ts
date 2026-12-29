import "server-only";

import type { Cart, CartLine, CouponAnswer } from "@contract";
import { placeOrderSchema } from "@/components/cart/orderSchema";
import type { CatalogImage } from "@/lib/catalog/types";
import { codeSchema } from "@/lib/coupons/schemas";
import { catalogSnapshot } from "@/lib/server/catalog";
import { quoteCoupon } from "@/lib/server/coupons";
import { CART_MAX_LINES, getCart, saveCart, type SavedCartLine } from "@/lib/server/customer-cart";
import { vendorLineInfo } from "@/lib/server/marketplace";
import { checkCartLines, priceCart, type Held } from "@/lib/server/orders";
import { canonicalLineId, parseLineId } from "@/lib/shopify/variants";
import { deliveryRule } from "@/lib/server/site-settings";
import { shippingFor } from "@/lib/store/shipping";
import { productHref } from "@/lib/store/types";
import { mobileSchema } from "@/lib/vendor/validators";
import { fileHref, isVendorLineSlug, VENDOR_LINE_PREFIX, vendorProductHref } from "@/lib/vendor/types";
import { z } from "@/lib/zod";
import { appImage } from "./image";

/**
 * The app's cart. The phone keeps only which products and how many; names, photos, prices and totals
 * come from here every time, so it can't show yesterday's price. The rules are the order's own
 * (checkCartLines, src/lib/server/orders.ts). A signed-in customer's cart is the website's saved cart.
 */

const QTY_MAX = 99;

const lineSchema = z.object({
  id: z.string().min(1).max(300),
  qty: z.number().int().min(1).max(QTY_MAX),
  install: z.boolean().optional().transform((v) => v ?? false),
});
export const cartRequestSchema = z.object({ lines: z.array(lineSchema).max(CART_MAX_LINES) });
type Wanted = z.output<typeof lineSchema>;

/** One line per product and choice: the same choices in another order are the same line. */
function tidy(lines: Wanted[]): Wanted[] {
  const out = new Map<string, Wanted>();
  for (const l of lines) {
    const id = isVendorLineSlug(l.id) ? l.id : (canonicalLineId(l.id) ?? l.id);
    const had = out.get(id);
    out.set(id, { id, qty: Math.min(QTY_MAX, (had?.qty ?? 0) + l.qty), install: (had?.install ?? false) || l.install });
  }
  return [...out.values()];
}

type Built = { line: CartLine; /** The line as the website's cart keeps it; null when the product is gone. */ saved: SavedCartLine | null };

async function build(requested: Wanted[], held?: Held | null): Promise<{ cart: Cart; built: Built[] }> {
  const wanted = tidy(requested);
  const [checks, { details }, vendors] = await Promise.all([
    checkCartLines(wanted, held?.qty),
    catalogSnapshot(),
    vendorLineInfo(wanted.filter((l) => isVendorLineSlug(l.id)).map((l) => l.id.slice(VENDOR_LINE_PREFIX.length))),
  ]);

  const built = wanted.map(({ id, qty, install }, i): Built => {
    const check = checks[i];
    const price = check.price ?? null;
    const installPrice = install && typeof check.install === "number" ? check.install : null;
    const common = { id, price, qty, install: installPrice, state: check.state, left: check.left ?? null };
    const savedCommon = { id, qty, price: price ?? 0, ...(installPrice !== null ? { install: installPrice } : {}) };

    if (isVendorLineSlug(id)) {
      const v = vendors.get(id.slice(VENDOR_LINE_PREFIX.length));
      if (v) {
        const image: CatalogImage = v.image ? { kind: "remote", src: fileHref(v.image), alt: v.title, fit: "contain", tone: "light" } : { kind: "none" };
        return {
          line: { ...common, slug: v.slug, seller: { slug: v.seller.slug, name: v.seller.name }, title: v.title, variant: null, image: appImage(image, v.title), mrp: price !== null && v.mrp > price ? v.mrp : null },
          saved: { ...savedCommon, price: v.price, slug: id, href: vendorProductHref(v.seller.slug, v.slug), name: v.title.slice(0, 200), ...(image.kind === "remote" ? { image } : {}), seller: v.seller },
        };
      }
    } else {
      const parsed = parseLineId(id);
      const d = parsed ? details.get(parsed.slug) : undefined;
      if (parsed && d) {
        const chosen = d.options.map((o) => o.values.find((v) => v.id === parsed.choices[o.id]));
        const variant = chosen.flatMap((v) => (v ? [v.label] : [])).join(" · ") || null;
        const mrp = d.mrp === null ? null : d.mrp + chosen.reduce((n, v) => n + (v?.mrpDelta ?? 0), 0);
        const first = d.images[0];
        return {
          line: { ...common, slug: d.slug, seller: null, title: d.title, variant, image: appImage(first, d.title), mrp: price !== null && mrp !== null && mrp > price ? mrp : null },
          saved: { ...savedCommon, price: price ?? d.price ?? 0, slug: d.slug, href: productHref(d.slug), name: d.title.slice(0, 200), ...(variant ? { variant: variant.slice(0, 200) } : {}), ...(first ? { image: { ...first, alt: (first.alt ?? d.title).slice(0, 200) } } : {}) },
        };
      }
    }
    return {
      line: { ...common, state: "gone", price: null, install: null, slug: id.split("?")[0].replace(VENDOR_LINE_PREFIX, ""), seller: null, title: "No longer sold", variant: null, image: null, mrp: null },
      saved: null,
    };
  });

  const lines = built.map((b) => b.line);
  // Only what can be ordered counts towards the total.
  const counted = lines.filter((l) => l.price !== null && (l.state === "ok" || l.state === "short"));
  const items = counted.reduce((n, l) => n + l.price! * l.qty, 0);
  const install = counted.reduce((n, l) => n + (l.install ?? 0) * l.qty, 0);
  const rule = await deliveryRule();
  const delivery = counted.length ? shippingFor(items, rule) : 0;
  return {
    built,
    cart: {
      lines,
      totals: { items, install, delivery, total: items + install + delivery, toFreeDelivery: Math.max(0, counted.length ? rule.freeOver - items : 0) },
      ready: lines.length > 0 && lines.every((l) => l.state === "ok"),
    },
  };
}

/** `held`: what the shopper's own unpaid order holds (heldByKey), which they can still have. */
export const viewCart = async (lines: Wanted[], held?: Held | null): Promise<Cart> => (await build(lines, held)).cart;

export async function savedCart(customerId: string): Promise<Cart> {
  const { lines } = await getCart(customerId);
  return viewCart(lines.map((l) => ({ id: l.id, qty: l.qty, install: l.install !== undefined })));
}

/** Replaces the customer's saved cart, in the website's own form. */
export async function replaceCart(customerId: string, lines: Wanted[]): Promise<Cart> {
  const [{ built, cart }, before] = await Promise.all([build(lines), getCart(customerId)]);
  // A product that is no longer sold keeps the name it was saved with, so the website can still say which one.
  const had = new Map(before.lines.map((l) => [l.id, l]));
  const save = built.flatMap(({ line, saved }) => {
    if (saved) return [saved];
    const old = had.get(line.id);
    return old ? [{ ...old, qty: line.qty }] : [];
  });
  await saveCart(customerId, save);
  return cart;
}

export const couponRequestSchema = z.object({ code: codeSchema, lines: placeOrderSchema.shape.lines, mobile: mobileSchema.optional() });

export async function checkCoupon(input: z.output<typeof couponRequestSchema>, customerId: string | null, held?: Held | null): Promise<CouponAnswer> {
  const cart = await priceCart(input.lines, held?.qty);
  const q = await quoteCoupon(input.code, { houseItems: cart.houseItems, subtotal: cart.subtotal, shipping: cart.shipping }, { phone: input.mobile ?? null, customerId }, held?.orderId ?? null);
  return { code: q.code, title: q.title, discount: q.discount, freeDelivery: q.freeShipping, delivery: q.shipping, total: q.total };
}
