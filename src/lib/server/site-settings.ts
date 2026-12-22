import "server-only";

import { sql, sqlOne } from "@/lib/db/client";
import { readAppHome, type AppHomeSettings } from "@/lib/app-home";
import { audit } from "./vendors";

/**
 * SITE SETTINGS: switches the owner changes from the admin area, without a deploy.
 *
 *   seller_covers_only  true (default): sellers' products that are not covers show "Coming soon"
 *                       on the website and can't be ordered. false: every approved, in-stock seller
 *                       product can be bought. Set on Admin → Product approvals (owner only).
 *                       Riderzpro's own products follow ONLY_CAR_COVERS_ON_SALE in on-sale.ts, and
 *                       sellers' Offline Store screens are never affected.
 *
 *   app_home            the buyer app's home screen: its sections in order, on or off, and a notice.
 *                       Set on Admin → App home.
 *
 * seller_covers_only is read on almost every shop page, so the value is kept in memory and asked again at most once a
 * second: a change shows on every server within a second.
 */

const SELLER_COVERS_ONLY = "seller_covers_only";
const CHECK_MS = 1_000;

type Cached = { at: number; value: Promise<boolean> };
const shared: { coversOnly: Cached | null } = ((globalThis as { __riderzproSettings?: { coversOnly: Cached | null } }).__riderzproSettings ??= {
  coversOnly: null,
});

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
