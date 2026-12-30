import "server-only";

import { sql, sqlOne } from "@/lib/db/client";
import { readAppHome, type AppHomeSettings } from "@/lib/app-home";
import { DEFAULT_DELIVERY, readDelivery, type DeliveryRule } from "@/lib/store/shipping";
import { readWarranty, type WarrantySettings } from "@/lib/warranty/types";
import { audit } from "./vendors";

/**
 * SITE SETTINGS: switches the owner changes from the admin area, without a deploy.
 *
 *   seller_covers_only  true (default): sellers' products that are not covers show "Coming soon"
 *                       on the website and can't be ordered. false: every approved, in-stock seller
 *                       product can be bought. Set on Admin → Product approvals (owner only).
 *                       Riderzpro's own products don't follow it (catalog_products.sale), and
 *                       sellers' Offline Store screens are never affected.
 *
 *   app_home            the buyer app's home screen: its sections in order, on or off, and a notice.
 *                       Set on Admin → App home.
 *
 *   delivery            from which amount delivery is free, and the charge below it. Set on Admin →
 *                       Delivery charge (owner only).
 *
 *   warranty            how long covers are under warranty, and the coupon shown to people who agree to offers when
 *                       they register one. Set on Admin → Product registrations (owner only).
 *
 * seller_covers_only and delivery are read on almost every shop page, so the values are kept in memory and asked again
 * at most once a second: a change shows on every server within a second.
 */

const SELLER_COVERS_ONLY = "seller_covers_only";
const CHECK_MS = 1_000;

type Cached<T> = { at: number; value: Promise<T> };
type Shared = { coversOnly: Cached<boolean> | null; delivery?: Cached<DeliveryRule> | null };
const shared: Shared = ((globalThis as { __riderzproSettings?: Shared }).__riderzproSettings ??= { coversOnly: null });

/** Whether sellers may sell only covers on the website right now (default true). */
export function sellerCoversOnly(): Promise<boolean> {
  const c = shared.coversOnly;
  if (c && Date.now() - c.at < CHECK_MS) return c.value;
  const value = sql<{ value: unknown }>("SELECT value FROM site_settings WHERE key = $1", [SELLER_COVERS_ONLY]).then(
    (rows) => rows[0]?.value !== false,
  );
  shared.coversOnly = { at: Date.now(), value };
  // A failed read is not kept: the next call asks again.
  value.catch(() => {
    if (shared.coversOnly?.value === value) shared.coversOnly = null;
  });
  return value;
}

/** The setting as the admin page shows it, with who changed it last. */
export async function sellerCoversOnlySetting(): Promise<{ coversOnly: boolean; updatedAt: string | null; updatedBy: string | null }> {
  const r = (
    await sql<{ value: unknown; updated_at: Date; updated_by: string | null }>(
      "SELECT value, updated_at, updated_by FROM site_settings WHERE key = $1",
      [SELLER_COVERS_ONLY],
    )
  )[0];
  return { coversOnly: r?.value !== false, updatedAt: r ? r.updated_at.toISOString() : null, updatedBy: r?.updated_by ?? null };
}

/** The owner turns "covers only" on or off for sellers' products. Recorded in the audit log. */
export async function setSellerCoversOnly(coversOnly: boolean, by: { id: string; email: string }, ip: string | null): Promise<void> {
  await sql(
    `INSERT INTO site_settings (key, value, updated_at, updated_by) VALUES ($1, $2::jsonb, now(), $3)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`,
    [SELLER_COVERS_ONLY, JSON.stringify(coversOnly), by.email],
  );
  shared.coversOnly = null;
  await audit({ type: "admin", id: by.email }, "settings.seller_covers_only", { detail: { coversOnly }, ip });
}

/* ------------------------------------------------------ the buyer app's home screen */

const APP_HOME = "app_home";

/** How the app's home screen is arranged (src/lib/app-home.ts), with who changed it last. */
export async function appHomeSetting(): Promise<AppHomeSettings & { updatedAt: string | null; updatedBy: string | null }> {
  const r = await sqlOne<{ value: unknown; updated_at: Date; updated_by: string | null }>(
    "SELECT value, updated_at, updated_by FROM site_settings WHERE key = $1",
    [APP_HOME],
  );
  return { ...readAppHome(r?.value), updatedAt: r ? new Date(r.updated_at).toISOString() : null, updatedBy: r?.updated_by ?? null };
}

export async function setAppHome(value: AppHomeSettings, by: { email: string }, ip: string | null): Promise<void> {
  await sql(
    `INSERT INTO site_settings (key, value, updated_at, updated_by) VALUES ($1, $2::jsonb, now(), $3)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`,
    [APP_HOME, JSON.stringify(value), by.email],
  );
  await audit({ type: "admin", id: by.email }, "settings.app_home", { detail: value, ip });
}

/* ------------------------------------------------------ the delivery charge */

const DELIVERY = "delivery";

/** The delivery charge of orders placed now. Throws when the database can't be read: an order never guesses it. */
export function deliveryRule(): Promise<DeliveryRule> {
  const c = shared.delivery;
  if (c && Date.now() - c.at < CHECK_MS) return c.value;
  const value = sql<{ value: unknown }>("SELECT value FROM site_settings WHERE key = $1", [DELIVERY]).then((rows) => readDelivery(rows[0]?.value));
  shared.delivery = { at: Date.now(), value };
  value.catch(() => {
    if (shared.delivery?.value === value) shared.delivery = null;
  });
  return value;
}

/** For texts and pages: they show the usual rule rather than fail. The order still checks the total. */
export const shownDelivery = (): Promise<DeliveryRule> => deliveryRule().catch(() => DEFAULT_DELIVERY);

/** The setting as the admin page shows it, with who changed it last. */
export async function deliverySetting(): Promise<{ rule: DeliveryRule; updatedAt: string | null; updatedBy: string | null }> {
  const r = await sqlOne<{ value: unknown; updated_at: Date; updated_by: string | null }>("SELECT value, updated_at, updated_by FROM site_settings WHERE key = $1", [DELIVERY]);
  return { rule: readDelivery(r?.value), updatedAt: r ? new Date(r.updated_at).toISOString() : null, updatedBy: r?.updated_by ?? null };
}

export async function setDelivery(rule: DeliveryRule, by: { email: string }, ip: string | null): Promise<void> {
  await sql(
    `INSERT INTO site_settings (key, value, updated_at, updated_by) VALUES ($1, $2::jsonb, now(), $3)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`,
    [DELIVERY, JSON.stringify(rule), by.email],
  );
  shared.delivery = null;
  await audit({ type: "admin", id: by.email }, "settings.delivery", { detail: rule, ip });
}

/* ------------------------------------------------------ product registrations */

const WARRANTY = "warranty";

export async function warrantySetting(): Promise<WarrantySettings> {
  const r = await sqlOne<{ value: unknown }>("SELECT value FROM site_settings WHERE key = $1", [WARRANTY]);
  return readWarranty(r?.value);
}

export async function setWarranty(value: WarrantySettings, by: { email: string }, ip: string | null): Promise<void> {
  await sql(
    `INSERT INTO site_settings (key, value, updated_at, updated_by) VALUES ($1, $2::jsonb, now(), $3)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`,
    [WARRANTY, JSON.stringify(value), by.email],
  );
  await audit({ type: "admin", id: by.email }, "settings.warranty", { detail: value, ip });
}
