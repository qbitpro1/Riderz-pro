import "server-only";

import { sql, sqlOne } from "@/lib/db/client";
import { seedDemoStore, DEMO_SLUG } from "./demo-store";
import { newToken } from "./security";
import { ensureStarterCategories } from "./starter-categories";
import { audit, type Actor } from "./vendors";

/**
 * Sets up the Indus Enterprises Offline Store by itself when the site starts, so the team sees it on
 * the website right after a deploy without anyone signing up or approving it.
 *
 * - Only in a database that has no sellers yet (Riderzpro's own store aside). Where any seller exists, a
 *   renamed Indus store included, nothing is created or changed; the Indus store only gets its shop
 *   categories if it has none.
 * - Creates the same store as the local one: approved, starter products with photos, the 14 shop
 *   categories (Car Cover tagged Bestseller), and the shop-screen details below.
 * - It gets a stand-in email and mobile and a random password nobody knows. Set its real login on
 *   Admin → Sellers → Demo store. (Development signs in with the development login instead.)
 * - Set SEED_INDUS_STORE=off on the server to switch this off.
 */

const EMAIL = "indus@example.com";
const MOBILE = "9000000000";

const SCREEN = {
  address: "Autoform Store, Lajpat Nagar, Delhi",
  offer: "Free fitting on all seat covers this week",
  aiEnabled: true,
  bargainEnabled: true,
  maxDiscountPct: 10,
};

const SYSTEM: Actor = { type: "system", id: "startup" };

export async function ensureIndusStore(): Promise<void> {
  if (process.env.SEED_INDUS_STORE === "off") return;

  const existing = await sqlOne<{ id: string }>("SELECT id FROM vendors WHERE slug = $1", [DEMO_SLUG]);
  if (existing) {
    await ensureStarterCategories(existing.id, SYSTEM);
    return;
  }
  if (await sqlOne("SELECT 1 FROM vendors WHERE NOT house LIMIT 1")) return;

  // The store, products, photos and categories, then the screen details.
  const made = await seedDemoStore({ email: EMAIL, mobile: MOBILE, password: newToken() }, SYSTEM, "startup");
  await sql(
    `INSERT INTO store_settings (vendor_id, ai_enabled, bargain_enabled, max_discount_pct, pay_on_screen, pay_at_counter, screen_address, screen_offer)
     VALUES ($1, $2, $3, $4, true, true, $5, $6)
     ON CONFLICT (vendor_id) DO NOTHING`,
    [made.vendorId, SCREEN.aiEnabled, SCREEN.bargainEnabled, SCREEN.maxDiscountPct, SCREEN.address, SCREEN.offer],
  );
  await audit(SYSTEM, "indus.bootstrap", { vendorId: made.vendorId, detail: { products: made.products, photos: made.photos } });
  console.info(`[indus] Indus Enterprises set up: ${made.products} products, ${made.photos} photos. Set its login on Admin → Sellers`);
}
