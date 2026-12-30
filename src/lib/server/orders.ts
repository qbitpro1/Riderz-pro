import "server-only";

import { installsIn, noInstallIn } from "@/lib/store/install";
import { sql, transaction, type Query, containsPattern } from "@/lib/db/client";
import { checkBuyable, parseLineId } from "@/lib/shopify/variants";
import { shippingFor } from "@/lib/store/shipping";
import { VENDOR_LINE_PREFIX, VENDOR_ORDER_MOVES, DEFAULT_COMMISSION_RATE, isVendorLineSlug, type VendorOrderStatus } from "@/lib/vendor/types";
import type { PlaceOrderInput } from "@/components/cart/orderSchema";
import type { CartLineCheck } from "@/lib/store/types";
import type { OrderItemView, VendorOrderDetail, VendorOrderListItem, WaitingOrderView } from "@/components/vendor/orders/types";
import type { AdminOrder, AdminOrderPart, OrderStatus } from "@/components/admin/orders/types";
import { billFor } from "@/lib/invoice/supplier";
import { ownPartStatus, type OwnPart, type OwnPartMove } from "@/lib/orders/own-part";
import { ApiError } from "./http";
import { invalidateCatalog, lineSlug, restoreHouseStock, takeHouseStock } from "./catalog";
import { newId, sha256 } from "./security";
import { LIVE_PRODUCT_WHERE } from "./vendor-products";
import { sellerOnSaleNow } from "@/lib/catalog/on-sale";
import { deliveryRule, sellerCoversOnly } from "./site-settings";
import { audit, notifyVendor, type Actor } from "./vendors";
import { applyCoupon, recordRedemption } from "./coupons";
import { emailTeamNewOrder, onOrderConfirmedMessages } from "./order-emails";
import { codMaxTotal } from "./cod";
import { giveReceipt } from "./customer-invoice";
import { tryIssueSellerBill } from "./seller-bills";
import { codCollection, type CodCollection } from "@/lib/payments/cod-collect";
import { proofHref, UPI_HOLD_HOURS, UPI_MAX_OPEN, type UpiStatus } from "@/lib/payments/upi";
import { paysUpi } from "@/lib/payments/ways";
import { GUEST_MAX_PIECES, GUEST_MAX_QTY, GUEST_MAX_UNPAID, type PaymentMethod, type PaymentStatus } from "@/lib/payments/types";

/**
 * ORDERS
 *
 * Checkout capture, the vendor's view of their own orders, and the admin's
 * view of all of them. Money is integer rupees, GST inclusive. Prices are
 * always recomputed here from the catalogue / database — the browser only
 * names products and quantities.
 */

export const OWN_PART_COLS = "house_shipped_at, house_courier, house_tracking, house_tracking_url, house_delivered_at, house_returned_at, house_return_reason";

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

/* ------------------------------------------------------------ place order */

/**
 * RZP-103001, RZP-103002, …: the next order's number, taken inside its transaction, so an order that falls through
 * leaves no gap. Orders wait here for each other, for the moment one takes to be written. Always six digits: the
 * app and the order pages know numbers by their length (ORDER_NUMBER in lib/orders/number.ts).
 */
export async function nextOrderNumber(q: Query): Promise<string> {
  const [c] = await q<{ last: number }>("UPDATE order_counter SET last = last + 1 RETURNING last");
  return `RZP-${c!.last}`;
}

type PricedItem = {
  kind: "house" | "vendor";
  ref: string;
  vendorId: string | null;
  title: string;
  variant: string | null;
  unit: number;
  install: number;
  qty: number;
};

type VendorProductLookup = {
  id: string;
  vendor_id: string;
  slug: string;
  title: string;
  department: string;
  group_slug: string;
  price: number;
  stock: number;
  commission_rate: string | null;
};

/** Pieces one unpaid order holds, by product: the house slug, or "vendor:" and the seller's product slug. */
export type Held = { orderId: string; qty: ReadonlyMap<string, number> };

export type PlacedOrderRecord = { id: string; number: string; total: number };

/**
 * Prices a cart from the server's own data (the browser only names products and quantities).
 * `houseItems` is Riderzpro's own products and installation, the part a coupon can lower.
 * `held` counts as available: for a preview only, never when placing.
 */
export async function priceCart(lines: PlaceOrderInput["lines"], held?: Held["qty"]) {
  const seen = new Set<string>();
  const items: PricedItem[] = [];
  const commissions = new Map<string, number>();
  const vendorWanted: { slug: string; qty: number }[] = [];

  for (const line of lines) {
    if (seen.has(line.id)) throw new ApiError(400, "invalid", "The same item appears twice in your cart.");
    seen.add(line.id);

    if (isVendorLineSlug(line.id)) {
      const slug = line.id.slice(VENDOR_LINE_PREFIX.length);
      if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw new ApiError(400, "invalid", "An item in your cart is not valid.");
      if (line.install) throw new ApiError(400, "invalid", "Installation is not offered for marketplace items.");
      vendorWanted.push({ slug, qty: line.qty });
      continue;
    }

    const mine = held?.get(lineSlug(line.id)) ?? 0;
    const buyable = await checkBuyable(line.id, mine);
    if (!buyable.ok) throw new ApiError(400, "invalid", buyable.reason);
    const parsed = parseLineId(line.id);
    if (!parsed) throw new ApiError(400, "invalid", "An item in your cart is not valid.");
    const { detail } = buyable;
    // Counted stock (the order's transaction takes it for real; this gives the shopper the number).
    if (detail.stock !== null && detail.stock + mine < line.qty) {
      throw new ApiError(409, "sold_out", detail.stock === 0 ? `${detail.title} just sold out.` : `Only ${detail.stock} of ${detail.title} left.`);
    }

    let unit = detail.price as number; // checkBuyable guarantees a price
    const labels: string[] = [];
    for (const opt of detail.options) {
      const value = opt.values.find((v) => v.id === parsed.choices[opt.id]);
      if (!value) throw new ApiError(400, "invalid", "An item option is not valid.");
      unit += value.priceDelta;
      labels.push(value.label);
    }
    let install = 0;
    if (line.install) {
      const price = detail.installation?.price ?? null;
      if (price === null) throw new ApiError(400, "invalid", `Installation is not available for ${detail.title}.`);
      install = price;
    }
    items.push({
      kind: "house",
      ref: line.id,
      vendorId: null,
      title: detail.title,
      variant: labels.length ? labels.join(" · ") : null,
      unit,
      install,
      qty: line.qty,
    });
  }

  if (vendorWanted.length > 0) {
    const rows = await sql<VendorProductLookup>(
      `SELECT p.id, p.vendor_id, p.slug, p.title, p.price, p.stock, p.department, p.group_slug, v.commission_rate
         FROM vendor_products p JOIN vendors v ON v.id = p.vendor_id
        WHERE p.slug = ANY($1) AND ${LIVE_PRODUCT_WHERE}`,
      [vendorWanted.map((w) => w.slug)],
    );
    const coversOnly = await sellerCoversOnly();
    for (const w of vendorWanted) {
      const p = rows.find((r) => r.slug === w.slug);
      if (!p) throw new ApiError(409, "unavailable_item", "An item in your cart is no longer available.");
      if (!sellerOnSaleNow(coversOnly, { department: p.department, group: p.group_slug, title: p.title })) {
        throw new ApiError(409, "unavailable_item", `${p.title} is coming soon and can't be ordered yet.`);
      }
      if (p.stock + (held?.get(VENDOR_LINE_PREFIX + w.slug) ?? 0) < w.qty) {
        throw new ApiError(409, "sold_out", p.stock === 0 ? `${p.title} just sold out.` : `Only ${p.stock} of ${p.title} left.`);
      }
      commissions.set(p.vendor_id, p.commission_rate === null ? DEFAULT_COMMISSION_RATE : Number(p.commission_rate));
      items.push({
        kind: "vendor",
        ref: p.id,
        vendorId: p.vendor_id,
        title: p.title,
        variant: null,
        unit: p.price,
        install: 0,
        qty: w.qty,
      });
    }
  }

  const merchandise = items.reduce((n, i) => n + i.unit * i.qty, 0);
  const installTotal = items.reduce((n, i) => n + i.install * i.qty, 0);
  const houseItems = items.filter((i) => i.kind === "house").reduce((n, i) => n + (i.unit + i.install) * i.qty, 0);
  return { items, commissions, subtotal: merchandise + installTotal, shipping: shippingFor(merchandise, await deliveryRule()), houseItems };
}

/**
 * Line by line, whether a cart can be ordered right now: the checks priceCart makes, but reported
 * per line instead of refusing the first bad one, so the cart can mark each item before payment.
 * Read only: nothing is reserved, and the order checks everything again.
 */
export async function checkCartLines(lines: { id: string; qty: number }[], held?: Held["qty"]): Promise<CartLineCheck[]> {
  const vendorSlugs = lines.filter((l) => isVendorLineSlug(l.id)).map((l) => l.id.slice(VENDOR_LINE_PREFIX.length));
  const vendorRows = vendorSlugs.length
    ? await sql<Pick<VendorProductLookup, "slug" | "title" | "price" | "stock" | "department" | "group_slug">>(
        `SELECT p.slug, p.title, p.price, p.stock, p.department, p.group_slug
           FROM vendor_products p JOIN vendors v ON v.id = p.vendor_id
          WHERE p.slug = ANY($1) AND ${LIVE_PRODUCT_WHERE}`,
        [vendorSlugs],
      )
    : [];
  const coversOnly = vendorSlugs.length ? await sellerCoversOnly() : true;

  const byStock = (id: string, stock: number | null, qty: number): CartLineCheck =>
    stock === null || stock >= qty ? { id, state: "ok" } : stock <= 0 ? { id, state: "sold_out" } : { id, state: "short", left: stock };

  return Promise.all(
    lines.map(async ({ id, qty }): Promise<CartLineCheck> => {
      if (isVendorLineSlug(id)) {
        const p = vendorRows.find((r) => r.slug === id.slice(VENDOR_LINE_PREFIX.length));
        if (!p) return { id, state: "gone" };
        if (!sellerOnSaleNow(coversOnly, { department: p.department, group: p.group_slug, title: p.title })) return { id, state: "coming_soon" };
        return { ...byStock(id, p.stock + (held?.get(id) ?? 0), qty), price: p.price, install: null };
      }
      const mine = held?.get(lineSlug(id)) ?? 0;
      const buyable = await checkBuyable(id, mine);
      if (!buyable.ok) return { id, state: buyable.code };
      const { detail } = buyable;
      const choices = parseLineId(id)?.choices ?? {};
      const price = detail.options.reduce((n, o) => n + (o.values.find((v) => v.id === choices[o.id])?.priceDelta ?? 0), detail.price as number);
      return { ...byStock(id, detail.stock === null ? null : detail.stock + mine, qty), price, install: detail.installation?.price ?? null };
    }),
  );
}

/**
 * A guest's order holds stock before anything is paid and nobody stands behind it, so it stays small:
 * otherwise one visitor could keep whole products from everyone else. An account may order more.
 */
async function checkGuestOrder(input: PlaceOrderInput): Promise<void> {
  const perProduct = new Map<string, number>();
  for (const l of input.lines) perProduct.set(lineSlug(l.id), (perProduct.get(lineSlug(l.id)) ?? 0) + l.qty);
  const pieces = [...perProduct.values()];
  if (Math.max(...pieces) > GUEST_MAX_QTY) throw new ApiError(409, "guest_limit", `Please sign in to order more than ${GUEST_MAX_QTY} of one product.`);
  if (pieces.reduce((a, b) => a + b, 0) > GUEST_MAX_PIECES) throw new ApiError(409, "guest_limit", `Please sign in to order more than ${GUEST_MAX_PIECES} items at once.`);
  const open = await sql<{ n: number }>(
    "SELECT count(*)::int AS n FROM orders WHERE customer_id IS NULL AND customer_phone = $1 AND payment_method = 'online' AND payment_status IN ('pending','failed') AND status = 'placed'",
    [input.customer.mobile],
  );
  if ((open[0]?.n ?? 0) >= GUEST_MAX_UNPAID) {
    throw new ApiError(409, "guest_limit", "Orders with this mobile number are still waiting for payment. Finish paying one of them, sign in, or try again in a few minutes.");
  }
}

/**
 * `customerId` comes from the session (never the request body); null for guest checkout.
 *
 * The order waits for its Razorpay payment (payments.ts). Stock is taken now and
 * held; sellers are told and see the order only once it is paid; unpaid orders are cancelled and
 * their stock released after a while (holdMinutes, releaseUnpaidOrders).
 */
export async function placeOrder(
  input: PlaceOrderInput,
  customerId: string | null = null,
  /** The Idempotency-Key of the press and what was asked with it (placeOrderOnce in order-once.ts). */
  request: { key: string; hash: string } | null = null,
): Promise<PlacedOrderRecord> {
  const { customer } = input;
  // Paying by UPI is an online order that waits for its money (upi.ts), with a row of its own beside it.
  const upi = input.paymentMethod === "upi";
  const method = upi ? "online" : input.paymentMethod;
  if (!customerId) await checkGuestOrder(input);
  if (input.lines.some((l) => l.install) && !installsIn(customer.state, customer.city)) throw new ApiError(400, "no_install_here", noInstallIn(customer.city));

  /* ---- 1. price every line from the server's own data ---- */
  const { items, commissions, subtotal, shipping: listShipping, houseItems } = await priceCart(input.lines);
  let shipping = listShipping;
  let discount = 0;
  let total = subtotal + shipping;
  /** The limit is on what is collected at the door: after a coupon. */
  const withinCash = (t: number) => {
    if (method === "cod" && t > codMaxTotal()) {
      throw new ApiError(409, "cod_limit", `Cash on delivery is for orders up to ₹${codMaxTotal().toLocaleString("en-IN")}. Please pay ${paysUpi() ? "by UPI" : "online"} for this order.`);
    }
  };

  /* ---- 2. write everything at once ---- */
  const orderId = newId("ord");
  /** The page showed another total (a price changed since): ask the shopper to look again. */
  const agreed = (t: number) => {
    if (input.expectedTotal !== undefined && input.expectedTotal !== t) {
      throw new ApiError(409, "price_changed", `Prices changed since you opened your cart. The total is now ₹${t.toLocaleString("en-IN")}. Check it and place the order again.`);
    }
  };
  if (!input.couponCode) {
    withinCash(total);
    agreed(total);
  }
  type Placed = { vendorId: string; vendorOrderId: string; count: number };
  type Low = { vendorId: string; title: string; stock: number };

  const { number, placed, low } = await transaction(async (q) => {
    // The coupon is checked again here, with its row locked, so two orders can't take its last use.
    const coupon = input.couponCode ? await applyCoupon(q, input.couponCode, { houseItems, subtotal, shipping: listShipping }, { phone: customer.mobile, customerId }) : null;
    if (coupon) {
      discount = coupon.discount;
      shipping = coupon.shipping;
      total = subtotal + shipping - discount;
      withinCash(total);
      agreed(total);
    }
    let number = "";
    for (let attempt = 0; attempt < 8 && !number; attempt++) {
      const candidate = await nextOrderNumber(q);
      const rows = await q<{ number: string }>(
        `INSERT INTO orders (id, number, customer_name, customer_phone, customer_email, address, city, state, pincode, notes, subtotal, shipping, total, customer_id,
                             payment_method, channel, delivery_lat, delivery_lng, delivery_geo, delivery_geo_at, discount, coupon_code, request_key, request_hash)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,CASE WHEN $17::float8 IS NULL THEN NULL ELSE now() END,$20,$21,$22,$23)
         ON CONFLICT (number) DO NOTHING RETURNING number`,
        [
          orderId, candidate, customer.name, customer.mobile, customer.email, customer.address, customer.city,
          customer.state, customer.pincode, customer.notes, subtotal, shipping, total, customerId,
          method, "online",
          // "Detect my location" at checkout; without it the address is geocoded when a rider accepts.
          input.deliveryPoint?.lat ?? null, input.deliveryPoint?.lng ?? null, input.deliveryPoint ? "device" : null,
          discount, coupon?.code ?? null, request?.key ?? null, request?.hash ?? null,
        ],
      );
      if (rows[0]) number = rows[0].number;
    }
    if (!number) throw new ApiError(503, "busy", "We couldn't create your order just now. Please try again.");
    if (upi) {
      if (total <= 0) throw new ApiError(409, "nothing_to_pay", "There is nothing to pay for this order. Please choose cash on delivery.");
      // Counted with the customer's row locked, so presses at the same moment can't go past the limit. NO KEY: the
      // order just inserted already shares a lock on that row, and a full FOR UPDATE would wait for the other press's.
      await q("SELECT id FROM customers WHERE id = $1 FOR NO KEY UPDATE", [customerId]);
      const open = await q<{ n: number }>(
        `SELECT count(*)::int AS n FROM upi_payments u JOIN orders o ON o.id = u.order_id
          WHERE o.customer_id = $1 AND o.status = 'placed' AND u.status IN ('waiting','rejected')`,
        [customerId],
      );
      if ((open[0]?.n ?? 0) >= UPI_MAX_OPEN) {
        throw new ApiError(409, "upi_open", `You have ${UPI_MAX_OPEN} orders waiting for payment. Pay one of them in My orders first.`);
      }
      await q("INSERT INTO upi_payments (order_id, amount, hold_until) VALUES ($1, $2, now() + make_interval(hours => $3))", [orderId, total, UPI_HOLD_HOURS]);
    }
    if (coupon) await recordRedemption(q, { couponId: coupon.couponId, orderId, phone: customer.mobile, saved: coupon.saved });

    // One part per vendor.
    const parts = new Map<string, { id: string; subtotal: number; count: number }>();
    for (const i of items) {
      if (!i.vendorId) continue;
      const p = parts.get(i.vendorId) ?? { id: newId("vor"), subtotal: 0, count: 0 };
      p.subtotal += i.unit * i.qty;
      p.count += 1;
      parts.set(i.vendorId, p);
    }
    for (const [vendorId, p] of parts) {
      await q(
        "INSERT INTO vendor_orders (id, order_id, vendor_id, subtotal, commission_rate) VALUES ($1,$2,$3,$4,$5)",
        [p.id, orderId, vendorId, p.subtotal, commissions.get(vendorId) ?? DEFAULT_COMMISSION_RATE],
      );
    }

    for (const i of items) {
      await q(
        // Tax and warranty are copied from the product now, so later edits or a delete can't change this invoice.
        `INSERT INTO order_items (id, order_id, vendor_order_id, product_kind, product_ref, title, variant, unit_price, install_price, qty, line_total,
                                  hsn, gst_rate, warranty_months)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,
                 (SELECT hsn FROM vendor_products WHERE id = $5::text AND $4::text = 'vendor'),
                 (SELECT gst_rate FROM vendor_products WHERE id = $5::text AND $4::text = 'vendor'),
                 (SELECT warranty_months FROM vendor_products WHERE id = $5::text AND $4::text = 'vendor'))`,
        [
          newId("itm"), orderId, i.vendorId ? parts.get(i.vendorId)!.id : null, i.kind, i.ref, i.title, i.variant,
          i.unit, i.install, i.qty, (i.unit + i.install) * i.qty,
        ],
      );
    }

    // Take the stock; a lost race rolls everything back. Fixed order avoids deadlocks.
    const low: Low[] = [];
    const vendorItems = items.filter((i) => i.kind === "vendor").sort((a, b) => (a.ref < b.ref ? -1 : 1));
    for (const i of vendorItems) {
      const rows = await q<{ stock: number; low_stock_at: number }>(
        "UPDATE vendor_products SET stock = stock - $2, updated_at = now() WHERE id = $1 AND stock >= $2 RETURNING stock, low_stock_at",
        [i.ref, i.qty],
      );
      if (!rows[0]) throw new ApiError(409, "sold_out", `${i.title} just sold out.`);
      if (rows[0].stock <= rows[0].low_stock_at) low.push({ vendorId: i.vendorId!, title: i.title, stock: rows[0].stock });
    }
    // Riderzpro's own products whose stock is counted in the catalogue (src/lib/server/catalog.ts).
    await takeHouseStock(q, items.filter((i) => i.kind === "house"));

    const placed: Placed[] = [...parts].map(([vendorId, p]) => ({ vendorId, vendorOrderId: p.id, count: p.count }));
    return { number, placed, low };
  });
  // Stock counts changed: the shop shows them at once.
  if (items.some((i) => i.kind === "house")) invalidateCatalog();

  /* ---- 3. after commit: tell the sellers; failures here must not undo the order ---- */
  try {
    // An online order reaches its sellers only once paid (notifySellersOfOrder, from payments.ts);
    // a cash-on-delivery order reaches them now.
    if (method !== "online") {
      for (const p of placed) {
        await notifyVendor(p.vendorId, {
          type: "order",
          title: `New order ${number}`,
          body: `${p.count} item${p.count === 1 ? "" : "s"} to pack and ship.`,
          link: `/vendor/dashboard/orders/${p.vendorOrderId}`,
        });
      }
    }
    for (const l of low) {
      await notifyVendor(l.vendorId, {
        type: "stock",
        title: l.stock === 0 ? `Out of stock: ${l.title}` : `Low stock: ${l.title}`,
        body: `${l.stock} left.`,
        link: "/vendor/dashboard/inventory",
      });
    }
    await audit({ type: "customer", id: sha256(customer.mobile).slice(0, 12) }, "order.place", {
      detail: { number, total, vendorParts: placed.length, paymentMethod: input.paymentMethod, ...(input.couponCode ? { coupon: input.couponCode, discount } : {}) },
    });
    // Online orders are confirmed when the Razorpay payment captures (via webhook/verify onOrderConfirmed),
    // and the team hears about them then; about a cash-on-delivery order now.
    if (method === "cod") await emailTeamNewOrder(orderId);
  } catch (err) {
    console.error("[orders] post-commit step failed", err instanceof Error ? err.message : err);
  }

  return { id: orderId, number, total };
}

/** Tell each seller about their part of an order (used when an online order is paid). */
export async function notifySellersOfOrder(orderId: string): Promise<void> {
  const parts = await sql<{ id: string; vendor_id: string; number: string; count: number; channel: string }>(
    `SELECT vo.id, vo.vendor_id, o.number, o.channel,
            (SELECT count(*)::int FROM order_items i WHERE i.vendor_order_id = vo.id) AS count
       FROM vendor_orders vo JOIN orders o ON o.id = vo.order_id
      WHERE vo.order_id = $1 AND vo.status IN ('new','accepted')`,
    [orderId],
  );
  for (const p of parts) {
    await notifyVendor(p.vendor_id, {
      type: "order",
      title: p.channel === "store" ? `Shop screen order ${p.number}: paid` : `New order ${p.number}`,
      body:
        p.channel === "store"
          ? `Paid on your shop screen. Hand over ${p.count} item${p.count === 1 ? "" : "s"} and mark it handed over.`
          : `${p.count} item${p.count === 1 ? "" : "s"} to pack and ship. Paid online.`,
      link: `/vendor/dashboard/orders/${p.id}`,
    });
  }
}

/**
 * Cancel an online order whose payment never arrived: every open seller part is cancelled, its
 * stock goes back on sale, and the order is cancelled. Runs inside the caller's transaction and
 * re-checks the order under a row lock. Returns false when the order no longer qualifies
 * (paid meanwhile, already cancelled, not an online order).
 */
export async function cancelUnpaidOnlineOrder(q: Query, orderId: string, reason: string): Promise<boolean> {
  const o = (
    await q<{ status: OrderStatus; payment_method: string; payment_status: string; number: string }>(
      "SELECT status, payment_method, payment_status, number FROM orders WHERE id = $1 FOR UPDATE",
      [orderId],
    )
  )[0];
  if (!o || o.payment_method !== "online" || o.status !== "placed" || !["pending", "failed"].includes(o.payment_status)) return false;
  // A UPI screenshot is waiting for the team: the customer says they paid, so a person decides.
  const upi = (await q<{ status: string }>("SELECT status FROM upi_payments WHERE order_id = $1", [orderId]))[0];
  if (upi?.status === "submitted") return false;
  const parts = await q<{ id: string }>(
    "SELECT id FROM vendor_orders WHERE order_id = $1 AND status IN ('new','accepted','packed') ORDER BY id FOR UPDATE",
    [orderId],
  );
  for (const p of parts) {
    await q(
      `UPDATE rider_jobs SET status='cancelled', cancel_reason=$2, closed_at=now(), updated_at=now()
        WHERE vendor_order_id = $1 AND status IN ('offered','accepted')`,
      [p.id, `Order cancelled: ${reason}`],
    );
    await q("UPDATE vendor_orders SET status='cancelled', cancelled_at=now(), cancel_reason=$2, updated_at=now() WHERE id=$1", [p.id, reason]);
    await restoreStock(q, p.id);
  }
  await restoreHouseStock(q, orderId);
  await q("UPDATE orders SET status='cancelled', payment_status='failed', updated_at=now() WHERE id=$1", [orderId]);
  await audit({ type: "system", id: "payments" }, "order.payment_expired", { detail: { orderId, number: o.number, parts: parts.length, reason } }, q);
  return true;
}

/** SQL value: the approved UPI screenshot of order `o` as { file, reference }, or null. */
export const UPI_PROOF_SQL = "(SELECT json_build_object('file', p.file_id, 'reference', p.reference) FROM upi_proofs p WHERE p.order_id = o.id AND p.decision = 'approved')";
export type UpiProofRow = { file: string; reference: string | null } | null;
export const upiPaid = (p: UpiProofRow) => p && { imageUrl: proofHref(p.file), reference: p.reference };

/** SQL condition: an online order still waiting for its money. Sellers never see or act on these. */
export const AWAITING_PAYMENT_SQL = "(o.payment_method = 'online' AND o.payment_status IN ('pending','failed'))";

/* ----------------------------------------------------------- shared bits */

type ItemRow = {
  id: string;
  order_id?: string;
  vendor_order_id: string | null;
  product_kind: "house" | "vendor";
  product_ref: string;
  title: string;
  variant: string | null;
  unit_price: number;
  install_price: number;
  qty: number;
  line_total: number;
  hsn?: string | null;
  gst_rate?: number | null;
};

const toItem = (r: ItemRow, withTax = false): OrderItemView => ({
  id: r.id,
  productKind: r.product_kind,
  productRef: r.product_ref,
  title: r.title,
  variant: r.variant,
  unitPrice: r.unit_price,
  installPrice: r.install_price,
  qty: r.qty,
  lineTotal: r.line_total,
  ...(withTax ? { hsn: r.hsn ?? null, gstRate: r.gst_rate ?? null } : {}),
});

/** Put a vendor order's products back on the shelf (cancelled or returned). */
export async function restoreStock(q: Query, vendorOrderId: string) {
  await q(
    `UPDATE vendor_products p SET stock = p.stock + i.qty, updated_at = now()
       FROM order_items i
      WHERE i.vendor_order_id = $1 AND i.product_kind = 'vendor' AND p.id = i.product_ref`,
    [vendorOrderId],
  );
}

const TERMINAL: VendorOrderStatus[] = ["delivered", "cancelled", "returned"];

/** When every seller part is finished, and Riderzpro's own is delivered if there is one, close the order. */
export async function settleOrderStatus(q: Query, orderId: string) {
  const parts = await q<{ status: VendorOrderStatus }>("SELECT status FROM vendor_orders WHERE order_id = $1", [orderId]);
  if (parts.length === 0 || !parts.every((p) => TERMINAL.includes(p.status))) return;
  const own = await q<{ has: boolean; delivered: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.vendor_order_id IS NULL) AS has, o.house_delivered_at IS NOT NULL AS delivered
       FROM orders o WHERE o.id = $1`,
    [orderId],
  );
  if (own[0]?.has && !own[0].delivered) return;
  const next: OrderStatus = !own[0]?.has && parts.every((p) => p.status === "cancelled") ? "cancelled" : "completed";
  await q("UPDATE orders SET status = $2, updated_at = now() WHERE id = $1 AND status <> $2", [orderId, next]);
  if (next === "completed") await giveReceipt(q, orderId);
  // Cash on delivery: a parcel that was handed over was paid for at the door.
  if (next === "completed") {
    await q(
      "UPDATE orders SET payment_status = 'paid', paid_at = COALESCE(paid_at, now()) WHERE id = $1 AND payment_method = 'cod' AND payment_status = 'pending'",
      [orderId],
    );
  }
}

/** What each parcel of a cash-on-delivery order collects (cod-collect.ts), or null for any other order. */
export async function codToCollect(orderId: string, q: Query = sql): Promise<CodCollection | null> {
  const o = (await q<{ shipping: number; discount: number; payment_method: string; status: OrderStatus }>("SELECT shipping, discount, payment_method, status FROM orders WHERE id = $1", [orderId]))[0];
  if (!o || o.payment_method !== "cod" || o.status === "cancelled") return null;
  const parts = await q<{ id: string; status: string; subtotal: number }>(
    "SELECT id, status, subtotal FROM vendor_orders WHERE order_id = $1 ORDER BY created_at, id",
    [orderId],
  );
  const house = await q<{ n: number }>("SELECT COALESCE(sum(line_total), 0)::int AS n FROM order_items WHERE order_id = $1 AND vendor_order_id IS NULL", [orderId]);
  return codCollection(o, parts, house[0]?.n ?? 0);
}

/* ------------------------------------------------------------- vendor side */

type ListRow = {
  id: string;
  status: VendorOrderStatus;
  subtotal: number;
  courier: string | null;
  tracking_number: string | null;
  created_at: Date;
  number: string;
  customer_name: string;
  city: string;
  state: string;
  pincode: string;
  channel: string;
  payment_method: string;
  upi_proof: UpiProofRow;
  item_count: number;
  first_title: string | null;
};

export async function listVendorOrders(vendorId: string, status?: VendorOrderStatus): Promise<VendorOrderListItem[]> {
  const rows = await sql<ListRow>(
    `SELECT vo.id, vo.status, vo.subtotal, vo.courier, vo.tracking_number, vo.created_at,
            o.number, o.customer_name, o.city, o.state, o.pincode, o.channel, o.payment_method, ${UPI_PROOF_SQL} AS upi_proof,
            COALESCE((SELECT sum(i.qty) FROM order_items i WHERE i.vendor_order_id = vo.id), 0)::int AS item_count,
            (SELECT i.title FROM order_items i WHERE i.vendor_order_id = vo.id ORDER BY i.title LIMIT 1) AS first_title
       FROM vendor_orders vo JOIN orders o ON o.id = vo.order_id
      WHERE vo.vendor_id = $1 AND ($2::text IS NULL OR vo.status = $2) AND NOT ${AWAITING_PAYMENT_SQL}
      ORDER BY vo.created_at DESC LIMIT 300`,
    [vendorId, status ?? null],
  );
  return rows.map((r) => ({
    id: r.id,
    number: r.number,
    createdAt: iso(r.created_at)!,
    status: r.status,
    customerName: r.customer_name,
    city: r.city,
    state: r.state,
    pincode: r.pincode,
    itemCount: r.item_count,
    firstTitle: r.first_title ?? "",
    subtotal: r.subtotal,
    courier: r.courier,
    trackingNumber: r.tracking_number,
    shopScreen: r.channel === "store",
    cod: r.payment_method === "cod",
    upi: upiPaid(r.upi_proof),
  }));
}

/**
 * Orders whose UPI screenshot waits for the team (upi.ts), oldest first: a seller's own items in them, or with
 * null Riderzpro's. AWAITING_PAYMENT_SQL keeps them out of every other list, count and action until then.
 */
export async function ordersWaitingForApproval(vendorId: string | null): Promise<WaitingOrderView[]> {
  return (
    await sql<{ number: string; created_at: Date; customer_name: string; city: string; state: string; items: WaitingOrderView["items"] }>(
      `SELECT o.number, o.created_at, o.customer_name, o.city, o.state,
              json_agg(json_build_object('title', i.title, 'variant', i.variant, 'qty', i.qty, 'total', i.line_total) ORDER BY i.id) AS items
         FROM orders o JOIN upi_payments u ON u.order_id = o.id JOIN order_items i ON i.order_id = o.id LEFT JOIN vendor_orders vo ON vo.id = i.vendor_order_id
        WHERE o.status = 'placed' AND u.status = 'submitted' AND ${AWAITING_PAYMENT_SQL}
          AND CASE WHEN $1::text IS NULL THEN i.product_kind = 'house' ELSE vo.vendor_id = $1 AND vo.status = 'new' END
        GROUP BY o.id ORDER BY o.created_at LIMIT 100`,
      [vendorId],
    )
  ).map((r) => ({ number: r.number, createdAt: iso(r.created_at)!, customerName: r.customer_name, city: r.city, state: r.state, items: r.items }));
}

type DetailRow = ListRow & {
  order_id: string;
  customer_phone: string;
  address: string;
  notes: string | null;
  cancel_reason: string | null;
  commission_rate: string;
  accepted_at: Date | null;
  packed_at: Date | null;
  shipped_at: Date | null;
  delivered_at: Date | null;
  cancelled_at: Date | null;
  returned_at: Date | null;
  payment_status: string;
};

/** One of THIS vendor's orders, or null. Only this vendor's items are included. */
export async function vendorOrderDetail(vendorId: string, id: string): Promise<VendorOrderDetail | null> {
  const r = (
    await sql<DetailRow>(
      `SELECT vo.id, vo.order_id, vo.status, vo.subtotal, vo.courier, vo.tracking_number, vo.created_at, vo.cancel_reason, vo.commission_rate,
              vo.accepted_at, vo.packed_at, vo.shipped_at, vo.delivered_at, vo.cancelled_at, vo.returned_at,
              o.number, o.customer_name, o.customer_phone, o.address, o.city, o.state, o.pincode, o.notes,
              o.channel, o.payment_method, o.payment_status, ${UPI_PROOF_SQL} AS upi_proof,
              0 AS item_count, NULL AS first_title
         FROM vendor_orders vo JOIN orders o ON o.id = vo.order_id
        WHERE vo.id = $1 AND vo.vendor_id = $2 AND NOT ${AWAITING_PAYMENT_SQL}`,
      [id, vendorId],
    )
  )[0];
  if (!r) return null;
  const items = await sql<ItemRow>(
    `SELECT i.id, i.vendor_order_id, i.product_kind, i.product_ref, i.title, i.variant, i.unit_price, i.install_price, i.qty, i.line_total,
            coalesce(i.hsn, p.hsn) AS hsn, coalesce(i.gst_rate, p.gst_rate) AS gst_rate
       FROM order_items i LEFT JOIN vendor_products p ON p.id = i.product_ref AND i.product_kind = 'vendor'
      WHERE i.vendor_order_id = $1 ORDER BY i.title, i.variant`,
    [id],
  );
  return {
    id: r.id,
    number: r.number,
    createdAt: iso(r.created_at)!,
    status: r.status,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    address: r.address,
    city: r.city,
    state: r.state,
    pincode: r.pincode,
    notes: r.notes,
    itemCount: items.reduce((n, i) => n + i.qty, 0),
    firstTitle: items[0]?.title ?? "",
    subtotal: r.subtotal,
    courier: r.courier,
    trackingNumber: r.tracking_number,
    items: items.map((i) => toItem(i, true)),
    cancelReason: r.cancel_reason,
    commissionRate: Number(r.commission_rate),
    acceptedAt: iso(r.accepted_at),
    packedAt: iso(r.packed_at),
    shippedAt: iso(r.shipped_at),
    deliveredAt: iso(r.delivered_at),
    cancelledAt: iso(r.cancelled_at),
    returnedAt: iso(r.returned_at),
    shopScreen: r.channel === "store",
    cod: r.payment_method === "cod",
    upi: upiPaid(r.upi_proof),
    codCollect: r.payment_method === "cod" ? ((await codToCollect(r.order_id))?.byParcel[r.id] ?? 0) : null,
    store: r.channel === "store" ? { pay: r.payment_method === "online" ? "online" : "counter", paid: r.payment_status === "paid" } : null,
    rider: await sql<{ name: string; status: "offered" | "accepted" | "picked_up" }>(
      `SELECT r.name, j.status FROM rider_jobs j JOIN riders r ON r.id = j.rider_id
        WHERE j.vendor_order_id = $1 AND j.status IN ('offered','accepted','picked_up') LIMIT 1`,
      [id],
    ).then((rows) => (rows[0] ? { firstName: rows[0].name.trim().split(/\s+/)[0], status: rows[0].status } : null)),
  };
}

/** A vendor moves their own order along. Identity (`vendorId`) comes from the session. */
export async function vendorChangeStatus(
  vendorId: string,
  id: string,
  input: { to: VendorOrderStatus; courier?: string; trackingNumber?: string; reason?: string },
): Promise<VendorOrderStatus> {
  const { to } = input;
  const courier = input.courier?.trim();
  const tracking = input.trackingNumber?.trim();
  const reason = input.reason?.trim();
  if (to === "shipped" && (!courier || !tracking)) {
    throw new ApiError(400, "invalid", "Enter the courier and tracking number.", {
      ...(courier ? {} : { courier: "Courier is required" }),
      ...(tracking ? {} : { trackingNumber: "Tracking number is required" }),
    });
  }
  if (to === "cancelled" && !reason) {
    throw new ApiError(400, "invalid", "Say why you are cancelling.", { reason: "A reason is required" });
  }

  const actor: Actor = { type: "vendor", id: vendorId };
  const now = await transaction(async (q) => {
    const row = (
      await q<{ status: VendorOrderStatus; order_id: string; number: string }>(
        `SELECT vo.status, vo.order_id, o.number FROM vendor_orders vo JOIN orders o ON o.id = vo.order_id
          WHERE vo.id = $1 AND vo.vendor_id = $2 AND NOT ${AWAITING_PAYMENT_SQL} FOR UPDATE OF vo`,
        [id, vendorId],
      )
    )[0];
    if (!row) throw new ApiError(404, "not_found", "Order not found.");
    if (!VENDOR_ORDER_MOVES[row.status]?.includes(to)) {
      throw new ApiError(409, "bad_transition", `This order is ${row.status.replace("_", " ")}; it can't move to ${to}.`);
    }
    // A Riderzpro rider delivering this shipment moves it to shipped and delivered; the seller doesn't.
    if (to === "shipped" || to === "delivered" || to === "cancelled") {
      const job = (await q("SELECT 1 FROM rider_jobs WHERE vendor_order_id = $1 AND status IN ('offered','accepted','picked_up')", [id]))[0];
      if (job) {
        throw new ApiError(
          409,
          "rider_assigned",
          to === "cancelled"
            ? "A Riderzpro rider is assigned to this order. Contact seller support to cancel it."
            : "A Riderzpro rider is collecting this order. Keep it packed; the rider marks it shipped and delivered.",
        );
      }
    }

    switch (to) {
      case "accepted":
        await q("UPDATE vendor_orders SET status='accepted', accepted_at=now(), updated_at=now() WHERE id=$1", [id]);
        break;
      case "packed":
        await q("UPDATE vendor_orders SET status='packed', packed_at=now(), updated_at=now() WHERE id=$1", [id]);
        break;
      case "shipped":
        await q(
          "UPDATE vendor_orders SET status='shipped', shipped_at=now(), courier=$2, tracking_number=$3, updated_at=now() WHERE id=$1",
          [id, courier, tracking],
        );
        break;
      case "delivered":
        await q("UPDATE vendor_orders SET status='delivered', delivered_at=now(), updated_at=now() WHERE id=$1", [id]);
        break;
      case "cancelled":
        await q(
          "UPDATE vendor_orders SET status='cancelled', cancelled_at=now(), cancel_reason=$2, updated_at=now() WHERE id=$1",
          [id, reason],
        );
        await restoreStock(q, id);
        break;
      default:
        throw new ApiError(409, "bad_transition", "That move isn't allowed.");
    }
    await settleOrderStatus(q, row.order_id);
    await audit(actor, `order.${to}`, { vendorId, detail: { vendorOrderId: id, number: row.number, from: row.status, courier, tracking, reason } }, q);
    return to;
  });
  if (now === "accepted") await tryIssueSellerBill(id);
  return now;
}

/**
 * A Riderzpro rider moves a seller's shipment: collected (packed → shipped) or handed over
 * (shipped → delivered). Runs inside the rider job's transaction; the seller is told.
 */
export async function riderMovePart(q: Query, vendorOrderId: string, to: "shipped" | "delivered", ref: string, riderId: string): Promise<void> {
  const row = (
    await q<{ status: VendorOrderStatus; order_id: string; vendor_id: string; number: string }>(
      `SELECT vo.status, vo.order_id, vo.vendor_id, o.number FROM vendor_orders vo JOIN orders o ON o.id = vo.order_id
        WHERE vo.id = $1 FOR UPDATE OF vo`,
      [vendorOrderId],
    )
  )[0];
  if (!row) throw new ApiError(404, "not_found", "Order not found.");
  const from: VendorOrderStatus = to === "shipped" ? "packed" : "shipped";
  if (row.status !== from) {
    throw new ApiError(
      409,
      "not_ready",
      to === "shipped" && (row.status === "accepted" || row.status === "new")
        ? "The seller hasn't packed this order yet. Ask them to mark it packed."
        : `This order is ${row.status.replace("_", " ")}, so it can't be marked ${to}.`,
    );
  }
  if (to === "shipped") {
    await q(
      "UPDATE vendor_orders SET status='shipped', shipped_at=now(), courier='Riderzpro rider', tracking_number=$2, updated_at=now() WHERE id=$1",
      [vendorOrderId, ref],
    );
  } else {
    await q("UPDATE vendor_orders SET status='delivered', delivered_at=now(), updated_at=now() WHERE id=$1", [vendorOrderId]);
  }
  await settleOrderStatus(q, row.order_id);
  await audit({ type: "system", id: `rider:${riderId}` }, `order.${to}`, { vendorId: row.vendor_id, detail: { vendorOrderId, number: row.number, from, ref, riderId } }, q);
  await notifyVendor(
    row.vendor_id,
    {
      type: "order",
      title: to === "shipped" ? `Order ${row.number} collected by our rider` : `Order ${row.number} delivered`,
      body: to === "shipped" ? "A Riderzpro rider picked up the parcel." : "Our rider handed the parcel to the customer.",
      link: `/vendor/dashboard/orders/${vendorOrderId}`,
    },
    q,
  );
}

/* -------------------------------------------------------------- admin side */

type AdminOrderRow = {
  id: string;
  number: string;
  status: OrderStatus;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  address: string;
  city: string;
  state: string;
  pincode: string;
  notes: string | null;
  subtotal: number;
  shipping: number;
  discount: number;
  coupon_code: string | null;
  total: number;
  channel: string;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  paid_at: Date | null;
  created_at: Date;
  receipt_at: Date | null;
  upi_status: UpiStatus | null;
} & OwnPartRow;

type PartRow = {
  id: string;
  order_id: string;
  vendor_id: string;
  store_name: string | null;
  status: VendorOrderStatus;
  subtotal: number;
  commission_rate: string;
  courier: string | null;
  tracking_number: string | null;
  cancel_reason: string | null;
  payout_id: string | null;
  delivered_at: Date | null;
};

async function assembleAdminOrders(rows: AdminOrderRow[]): Promise<AdminOrder[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const parts = await sql<PartRow>(
    `SELECT vo.id, vo.order_id, vo.vendor_id, v.store_name, vo.status, vo.subtotal, vo.commission_rate, vo.courier,
            vo.tracking_number, vo.cancel_reason, vo.payout_id, vo.delivered_at
       FROM vendor_orders vo JOIN vendors v ON v.id = vo.vendor_id
      WHERE vo.order_id = ANY($1) ORDER BY vo.created_at, vo.id`,
    [ids],
  );
  const items = await sql<ItemRow>(
    `SELECT id, order_id, vendor_order_id, product_kind, product_ref, title, variant, unit_price, install_price, qty, line_total
       FROM order_items WHERE order_id = ANY($1) ORDER BY title, variant`,
    [ids],
  );
  return rows.map((r) => {
    const mine = items.filter((i) => i.order_id === r.id);
    const adminParts: AdminOrderPart[] = parts
      .filter((p) => p.order_id === r.id)
      .map((p) => ({
        id: p.id,
        vendorId: p.vendor_id,
        storeName: p.store_name ?? "Seller",
        status: p.status,
        subtotal: p.subtotal,
        commissionRate: Number(p.commission_rate),
        courier: p.courier,
        trackingNumber: p.tracking_number,
        cancelReason: p.cancel_reason,
        paidOut: Boolean(p.payout_id),
        deliveredAt: iso(p.delivered_at),
        items: mine.filter((i) => i.vendor_order_id === p.id).map((i) => toItem(i)),
      }));
    const houseItems = mine.filter((i) => !i.vendor_order_id);
    const cod = r.payment_method === "cod" && r.status !== "cancelled" ? codCollection(r, parts.filter((p) => p.order_id === r.id), houseItems.reduce((n, i) => n + i.line_total, 0)) : null;
    return {
      codCollect: cod,
      id: r.id,
      number: r.number,
      status: r.status,
      customerName: r.customer_name,
      customerPhone: r.customer_phone,
      customerEmail: r.customer_email,
      address: r.address,
      city: r.city,
      state: r.state,
      pincode: r.pincode,
      notes: r.notes,
      subtotal: r.subtotal,
      shipping: r.shipping,
      discount: r.discount,
      couponCode: r.coupon_code,
      total: r.total,
      channel: r.channel,
      paymentMethod: r.payment_method,
      paymentStatus: r.payment_status,
      upi: r.upi_status,
      paidAt: iso(r.paid_at),
      createdAt: iso(r.created_at)!,
      parts: adminParts,
      houseItems: houseItems.map((i) => toItem(i)),
      own: toOwnPart(r),
      bill: billFor(r.receipt_at),
    };
  });
}

const ORDER_COLS =
  "id, number, status, customer_name, customer_phone, customer_email, address, city, state, pincode, notes, subtotal, shipping, discount, coupon_code, total, channel, payment_method, payment_status, paid_at, created_at, receipt_at, (SELECT u.status FROM upi_payments u WHERE u.order_id = orders.id) AS upi_status, " + OWN_PART_COLS;

export const ADMIN_ORDERS_PER_PAGE = 50;

/** One page of orders, newest first, with how many match in all. */
export async function listAdminOrders(opts: { status?: OrderStatus; q?: string; page?: number; /** Only orders whose UPI screenshot waits for the team, the longest waiting first. */ upiToCheck?: boolean } = {}): Promise<{ orders: AdminOrder[]; total: number; counts: Record<string, number> }> {
  const q = opts.q?.trim().slice(0, 80) || null;
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const match = (opts.upiToCheck ? "EXISTS (SELECT 1 FROM upi_payments u WHERE u.order_id = orders.id AND u.status = 'submitted') AND " : "") + "($1::text IS NULL OR number ILIKE $1 OR customer_name ILIKE $1 OR customer_phone LIKE $1)";
  const counted = await sql<{ status: OrderStatus; n: number }>(`SELECT status, count(*)::int AS n FROM orders WHERE ${match} GROUP BY status`, [q ? containsPattern(q) : null]);
  const counts = Object.fromEntries(counted.map((c) => [c.status, c.n]));
  const total = opts.status ? (counts[opts.status] ?? 0) : counted.reduce((n, c) => n + c.n, 0);
  const rows = await sql<AdminOrderRow>(
    `SELECT ${ORDER_COLS} FROM orders
      WHERE ${match} AND ($2::text IS NULL OR status = $2)
      ORDER BY created_at ${opts.upiToCheck ? "ASC" : "DESC"}, id LIMIT $3 OFFSET $4`,
    [q ? containsPattern(q) : null, opts.status ?? null, ADMIN_ORDERS_PER_PAGE, (page - 1) * ADMIN_ORDERS_PER_PAGE],
  );
  return { orders: await assembleAdminOrders(rows), total, counts };
}

export async function adminOrderDetail(id: string): Promise<AdminOrder | null> {
  const rows = await sql<AdminOrderRow>(`SELECT ${ORDER_COLS} FROM orders WHERE id = $1`, [id]);
  return (await assembleAdminOrders(rows))[0] ?? null;
}

const ADMIN_MOVES: Partial<Record<VendorOrderStatus, VendorOrderStatus[]>> = {
  new: ["cancelled"],
  accepted: ["cancelled"],
  packed: ["cancelled"],
  shipped: ["cancelled"],
  delivered: ["return_requested", "returned"],
  return_requested: ["returned"],
};

/** Admin cancels a seller part or records a return. Restores stock; a returned order never pays out. */
export async function adminChangePartStatus(
  actor: string,
  vendorOrderId: string,
  to: "cancelled" | "return_requested" | "returned",
  reason: string,
): Promise<void> {
  await transaction(async (q) => {
    const row = (
      await q<{ status: VendorOrderStatus; order_id: string; vendor_id: string; payout_id: string | null; number: string }>(
        `SELECT vo.status, vo.order_id, vo.vendor_id, vo.payout_id, o.number
           FROM vendor_orders vo JOIN orders o ON o.id = vo.order_id WHERE vo.id = $1 FOR UPDATE OF vo`,
        [vendorOrderId],
      )
    )[0];
    if (!row) throw new ApiError(404, "not_found", "Order not found.");
    if (!ADMIN_MOVES[row.status]?.includes(to)) {
      throw new ApiError(409, "bad_transition", `This part is ${row.status.replace("_", " ")}; it can't move to ${to.replace("_", " ")}.`);
    }
    if (to === "cancelled") {
      // A rider job not yet picked up ends with the order; one on the road must be finished first.
      const onRoad = (await q("SELECT 1 FROM rider_jobs WHERE vendor_order_id = $1 AND status = 'picked_up'", [vendorOrderId]))[0];
      if (onRoad) throw new ApiError(409, "rider_on_road", "A rider has already picked this up. Finish or return the delivery first.");
      await q(
        `UPDATE rider_jobs SET status='cancelled', cancel_reason=$2, closed_at=now(), updated_at=now()
          WHERE vendor_order_id = $1 AND status IN ('offered','accepted')`,
        [vendorOrderId, `Order cancelled: ${reason}`],
      );
      await q("UPDATE vendor_orders SET status='cancelled', cancelled_at=now(), cancel_reason=$2, updated_at=now() WHERE id=$1", [vendorOrderId, reason]);
      await restoreStock(q, vendorOrderId);
    } else if (to === "returned") {
      await q("UPDATE vendor_orders SET status='returned', returned_at=now(), cancel_reason=$2, updated_at=now() WHERE id=$1", [vendorOrderId, reason]);
      await restoreStock(q, vendorOrderId);
    } else {
      await q("UPDATE vendor_orders SET status='return_requested', cancel_reason=$2, updated_at=now() WHERE id=$1", [vendorOrderId, reason]);
    }
    await settleOrderStatus(q, row.order_id);
    await audit(
      { type: "admin", id: actor },
      `order.admin_${to}`,
      { vendorId: row.vendor_id, detail: { vendorOrderId, number: row.number, from: row.status, reason, alreadyPaidOut: Boolean(row.payout_id) } },
      q,
    );
    await notifyVendor(
      row.vendor_id,
      {
        type: "order",
        title: `Order ${row.number} ${to === "cancelled" ? "cancelled" : to === "returned" ? "returned" : "return requested"}`,
        body: reason,
        link: `/vendor/dashboard/orders/${vendorOrderId}`,
      },
      q,
    );
  });
}

/* ---- Riderzpro's own part: how it travels (migration 036) ---- */

export type OwnPartRow = {
  house_shipped_at: Date | null;
  house_courier: string | null;
  house_tracking: string | null;
  house_tracking_url: string | null;
  house_delivered_at: Date | null;
  house_returned_at: Date | null;
  house_return_reason: string | null;
};
export const toOwnPart = (r: OwnPartRow): OwnPart => ({
  shippedAt: iso(r.house_shipped_at),
  courier: r.house_courier,
  trackingNumber: r.house_tracking,
  trackingUrl: r.house_tracking_url,
  deliveredAt: iso(r.house_delivered_at),
  returnedAt: iso(r.house_returned_at),
  returnReason: r.house_return_reason,
});

/**
 * Staff move what Riderzpro itself sends: shipped (again, to correct the courier or number), delivered, or
 * returned, which puts its stock back. Delivering closes the order unless a seller's part is still open.
 * A refund is separate, on the order's Payment card.
 */
export async function moveOwnPart(actor: string, orderId: string, m: OwnPartMove): Promise<void> {
  await transaction(async (q) => {
    const o = (
      await q<OwnPartRow & { status: OrderStatus; number: string; own: boolean }>(
        `SELECT o.status, o.number, ${OWN_PART_COLS}, EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.vendor_order_id IS NULL AND i.product_kind = 'house') AS own
           FROM orders o WHERE o.id = $1 FOR UPDATE OF o`,
        [orderId],
      )
    )[0];
    if (!o || !o.own) throw new ApiError(404, "not_found", "Order not found.");
    const at = ownPartStatus(o.status, { shippedAt: o.house_shipped_at, deliveredAt: o.house_delivered_at, returnedAt: o.house_returned_at });
    const from = { shipped: ["accepted", "shipped"], delivered: ["accepted", "shipped"], returned: ["delivered"] }[m.to];
    if (!from.includes(at)) {
      const is = { new: "waiting to be confirmed", accepted: "not delivered yet", shipped: "not delivered yet", delivered: "delivered", returned: "returned", cancelled: "cancelled" }[at];
      throw new ApiError(409, "bad_transition", `This order is ${is}, so it can't be marked ${m.to}.`);
    }
    if (m.to === "shipped") {
      await q(
        "UPDATE orders SET house_shipped_at = COALESCE(house_shipped_at, now()), house_courier = $2, house_tracking = $3, house_tracking_url = $4, updated_at = now() WHERE id = $1",
        [orderId, m.courier, m.trackingNumber, m.trackingUrl],
      );
    } else if (m.to === "delivered") {
      await q("UPDATE orders SET house_delivered_at = now(), updated_at = now() WHERE id = $1", [orderId]);
      await closeIfDone(q, orderId);
    } else {
      await q("UPDATE orders SET house_returned_at = now(), house_return_reason = $2, updated_at = now() WHERE id = $1", [orderId, m.reason]);
      await restoreHouseStock(q, orderId);
    }
    await audit({ type: "admin", id: actor }, `order.own_${m.to}`, { detail: { orderId, number: o.number, from: at, ...m } }, q);
  });
  if (m.to === "returned") invalidateCatalog();
}

/** Riderzpro's own part was delivered: the order is complete once no seller's part is open. */
async function closeIfDone(q: Query, orderId: string): Promise<void> {
  const open = await q("SELECT 1 FROM vendor_orders WHERE order_id = $1 AND status NOT IN ('delivered','cancelled','returned') LIMIT 1", [orderId]);
  if (open.length) return;
  await q("UPDATE orders SET status = 'completed', updated_at = now() WHERE id = $1", [orderId]);
  await q("UPDATE orders SET payment_status = 'paid', paid_at = COALESCE(paid_at, now()) WHERE id = $1 AND payment_method = 'cod' AND payment_status = 'pending'", [orderId]);
}

const ORDER_MOVES: Record<OrderStatus, OrderStatus[]> = {
  placed: ["confirmed", "cancelled"],
  confirmed: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

/** Order-level status for the house's own part of an order (placed → confirmed → completed / cancelled). */
export async function adminChangeOrderStatus(actor: string, orderId: string, to: OrderStatus): Promise<void> {
  await transaction(async (q) => {
    const row = (
      await q<{ status: OrderStatus; number: string; payment_method: PaymentMethod; payment_status: PaymentStatus; total: number; house_delivered_at: Date | null }>(
        "SELECT status, number, payment_method, payment_status, total, house_delivered_at FROM orders WHERE id = $1 FOR UPDATE",
        [orderId],
      )
    )[0];
    if (!row) throw new ApiError(404, "not_found", "Order not found.");
    if (!ORDER_MOVES[row.status].includes(to)) {
      throw new ApiError(409, "bad_transition", `This order is ${row.status}; it can't move to ${to}.`);
    }
    // An online order is confirmed by its payment, never by hand.
    if (to !== "cancelled" && row.payment_method === "online" && (row.payment_status === "pending" || row.payment_status === "failed")) {
      throw new ApiError(409, "awaiting_payment", "This order hasn't been paid yet. It is confirmed when its payment is.");
    }
    if (to === "cancelled" && row.house_delivered_at) {
      throw new ApiError(409, "delivered", "Riderzpro's part of this order was delivered. Record a return instead of cancelling.");
    }
    if (to === "completed" || to === "cancelled") {
      const open = await q<{ n: number }>(
        "SELECT count(*)::int AS n FROM vendor_orders WHERE order_id = $1 AND status NOT IN ('delivered','cancelled','returned')",
        [orderId],
      );
      if ((open[0]?.n ?? 0) > 0) {
        throw new ApiError(409, "parts_open", "Finish or cancel each seller's part of this order first.");
      }
    }
    await q(
      `UPDATE orders o SET status = $2, updated_at = now(),
              house_delivered_at = CASE WHEN $2 = 'completed' AND EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.vendor_order_id IS NULL)
                                        THEN COALESCE(house_delivered_at, now()) ELSE house_delivered_at END
        WHERE id = $1`,
      [orderId, to],
    );
    if (to !== "cancelled") await giveReceipt(q, orderId);
    // Cash on delivery: the money was collected at the door, so a completed COD order counts as paid.
    if (to === "completed" && row.payment_method === "cod") {
      await q("UPDATE orders SET payment_status = 'paid', paid_at = COALESCE(paid_at, now()) WHERE id = $1", [orderId]);
    }
    if (to === "cancelled") await restoreHouseStock(q, orderId);
    // Cancelling a paid online order does not move money by itself: the admin order page then shows
    // the refundable amount and the refund form (payments.ts adminRefund). The audit row records it.
    const refundDue = to === "cancelled" && row.payment_method === "online" && (row.payment_status === "paid" || row.payment_status === "partially_refunded");
    await audit({ type: "admin", id: actor }, `order.status_${to}`, { detail: { orderId, number: row.number, from: row.status, ...(refundDue ? { refundDue: true } : {}) } }, q);
  });
  if (to === "cancelled") invalidateCatalog();
  // Invoice or receipt, confirmation email and SMS, once per order (a paid online order already had them).
  if (to === "confirmed") await onOrderConfirmedMessages(orderId);
}
