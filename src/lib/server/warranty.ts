import "server-only";

import { randomInt } from "node:crypto";
import { sql, sqlOne } from "@/lib/db/client";
import { couponOffer, type CouponKind } from "@/lib/coupons/types";
import { OFFERS_TEXT, type ProductKind, type Registered, type Shop } from "@/lib/warranty/types";
import type { RegistrationInput } from "@/lib/warranty/schema";
import { ApiError } from "./http";
import { newId } from "./security";
import { warrantySetting } from "./site-settings";
import { audit } from "./vendors";

/**
 * PRODUCT REGISTRATIONS
 *
 * Someone who bought one of our products, here or on another site, registers it on /warranty. The registration never
 * depends on agreeing to offers: that is a separate box, off until they tick it, and the words, the time and any later
 * "stop" are kept. Only people who said yes, and haven't stopped, are in the offers list.
 *
 * The number isn't checked with a code, so the first message sent to it should say who it is from and how to stop.
 */

/** No 0/O or 1/I, so it can be read out on the phone. */
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newNumber = () => `REG-${Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join("")}`;

const UNTIL = "to_char(bought_on + make_interval(months => warranty_months), 'YYYY-MM-DD')";

/** The coupon shown to people who agree to offers; null when none is chosen or it can't be used now. */
export async function thankYouCoupon(): Promise<Registered["coupon"]> {
  const { couponCode } = await warrantySetting();
  if (!couponCode) return null;
  const c = await sqlOne<{ code: string; kind: CouponKind; value: number; max_discount: number | null; min_order: number }>(
    `SELECT code, kind, value, max_discount, min_order FROM coupons
      WHERE code = $1 AND status = 'active' AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at > now())
        AND (usage_limit IS NULL OR usage_limit > (SELECT count(*) FROM coupon_redemptions r JOIN orders o ON o.id = r.order_id
                                                    WHERE r.coupon_id = coupons.id AND o.status <> 'cancelled'))`,
    [couponCode],
  );
  return c && { code: c.code, offer: couponOffer({ kind: c.kind, value: c.value, maxDiscount: c.max_discount }), minOrder: c.min_order };
}

/**
 * Saves a registration. The same purchase sent twice is one registration with one number; a yes to offers given the
 * second time counts, and leaving the box empty then doesn't take an earlier yes back.
 */
export async function registerProduct(v: RegistrationInput): Promise<Registered> {
  const { coverMonths } = await warrantySetting();
  const months = v.product === "other" ? null : coverMonths;
  const r = await sqlOne<{ number: string; until: string | null }>(
    `INSERT INTO warranty_registrations AS w (id, number, name, phone, product, product_name, vehicle, bought_from, order_ref, bought_on, warranty_months, offers_text, offers_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::date,$11::int,$12::text, CASE WHEN $12::text IS NOT NULL THEN now() END)
     ON CONFLICT (phone, product, lower(COALESCE(product_name, '')), lower(vehicle), bought_from, bought_on, COALESCE(order_ref, ''))
     DO UPDATE SET offers_text = COALESCE(EXCLUDED.offers_text, w.offers_text), offers_at = COALESCE(EXCLUDED.offers_at, w.offers_at),
                   offers_stopped_at = CASE WHEN EXCLUDED.offers_at IS NULL THEN w.offers_stopped_at END
     RETURNING number, ${UNTIL} AS until`,
    [newId("war"), newNumber(), v.name, v.mobile, v.product, v.productName, v.vehicle, v.boughtFrom, v.orderRef, v.boughtOn, months, v.offers ? OFFERS_TEXT : null],
  );
  // A new yes also ends an earlier "stop" on this number's other registrations.
  if (v.offers) await sql("UPDATE warranty_registrations SET offers_stopped_at = NULL WHERE phone = $1 AND offers_stopped_at IS NOT NULL", [v.mobile]);
  return { number: r!.number, until: r!.until, offers: v.offers, coupon: v.offers ? await thankYouCoupon() : null };
}

/* ----------------------------------------------------------------- admin */

export type AdminRegistration = {
  id: string;
  number: string;
  name: string;
  phone: string;
  product: ProductKind;
  productName: string | null;
  vehicle: string;
  boughtFrom: Shop;
  orderRef: string | null;
  boughtOn: string;
  until: string | null;
  offers: "yes" | "no" | "stopped";
  offersAt: string | null;
  createdAt: string;
};

type Row = {
  id: string; number: string; name: string; phone: string; product: ProductKind; product_name: string | null; vehicle: string; bought_from: Shop;
  order_ref: string | null; bought: string; until: string | null; offers_at: Date | null; offers_stopped_at: Date | null; created_at: Date;
};
const COLS = `id, number, name, phone, product, product_name, vehicle, bought_from, order_ref, to_char(bought_on, 'YYYY-MM-DD') AS bought, ${UNTIL} AS until, offers_at, offers_stopped_at, created_at`;
const SAYS_YES = "offers_at IS NOT NULL AND offers_stopped_at IS NULL";

const toAdmin = (r: Row): AdminRegistration => ({
  id: r.id, number: r.number, name: r.name, phone: r.phone, product: r.product, productName: r.product_name, vehicle: r.vehicle,
  boughtFrom: r.bought_from, orderRef: r.order_ref, boughtOn: r.bought, until: r.until,
  offers: r.offers_stopped_at ? "stopped" : r.offers_at ? "yes" : "no",
  offersAt: r.offers_at && new Date(r.offers_at).toISOString(),
  createdAt: new Date(r.created_at).toISOString(),
});

export const LIST_MAX = 200;

/** Newest first; `q` looks in the name, number, vehicle, registration and order number. */
export async function listRegistrations(opts: { q?: string; offersOnly?: boolean }): Promise<AdminRegistration[]> {
  const q = (opts.q ?? "").trim().slice(0, 80).toLowerCase();
  const rows = await sql<Row>(
    `SELECT ${COLS} FROM warranty_registrations
      WHERE ($1::text = '' OR position($1::text in lower(concat_ws(' ', name, phone, vehicle, number, order_ref, product_name))) > 0)
        AND (NOT $2::boolean OR (${SAYS_YES}))
      ORDER BY created_at DESC, id LIMIT ${LIST_MAX}`,
    [q, opts.offersOnly ?? false],
  );
  return rows.map(toAdmin);
}

export type RegistrationCounts = { total: number; week: number; offers: number; shops: { shop: string; n: number }[] };

/** `offers` counts people (numbers), not registrations. */
export async function registrationCounts(): Promise<RegistrationCounts> {
  const [c, shops] = await Promise.all([
    sqlOne<{ total: number; week: number; offers: number }>(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS week,
              count(DISTINCT phone) FILTER (WHERE ${SAYS_YES})::int AS offers FROM warranty_registrations`,
    ),
    sql<{ shop: string; n: number }>("SELECT bought_from AS shop, count(*)::int AS n FROM warranty_registrations GROUP BY 1 ORDER BY 2 DESC, 1"),
  ]);
  return { ...(c ?? { total: 0, week: 0, offers: 0 }), shops };
}

/** Everyone who said yes to offers and hasn't stopped: one row per number, their newest product. */
export async function offersList(): Promise<AdminRegistration[]> {
  const rows = await sql<Row>(
    `SELECT * FROM (SELECT DISTINCT ON (phone) ${COLS} FROM warranty_registrations WHERE ${SAYS_YES} ORDER BY phone, created_at DESC, id) x ORDER BY created_at DESC`,
  );
  return rows.map(toAdmin);
}

/** stop_offers: they asked us to stop, so for all this number's registrations. remove: they asked us to delete it. */
export async function registrationAction(actor: string, id: string, action: "stop_offers" | "remove", ip: string): Promise<void> {
  const rows = await sql<{ number: string }>(
    action === "remove"
      ? "DELETE FROM warranty_registrations WHERE id = $1 RETURNING number"
      : `UPDATE warranty_registrations SET offers_stopped_at = now()
          WHERE phone = (SELECT phone FROM warranty_registrations WHERE id = $1) AND ${SAYS_YES} RETURNING number`,
    [id],
  );
  if (!rows[0]) throw new ApiError(404, "not_found", action === "remove" ? "That registration is already gone." : "Offers are already off for this number.");
  await audit({ type: "admin", id: actor }, `warranty.${action}`, { ip, detail: { numbers: rows.map((r) => r.number) } });
}
