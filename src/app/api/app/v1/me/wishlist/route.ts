import { knownCar } from "@/lib/server/app/catalog";
import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { saveProduct, savedProducts } from "@/lib/server/app/wishlist";
import { removeWishlistItem } from "@/lib/server/customers";
import { ApiError, rateLimit, readJson } from "@/lib/server/http";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/i;
const slugSchema = z.string().regex(SLUG, "Not a product");
const schema = z.object({ slug: slugSchema, seller: slugSchema.nullable().optional() });

/** GET ?car= → { products }, last saved first, with today's prices. Ones no longer sold are left out. */
export const GET = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  return appOk({ products: await savedProducts(me.id, knownCar(new URL(req.url).searchParams.get("car"))) });
});

/** PUT { slug, seller? } (the seller's slug) → { saved } */
export const PUT = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  await rateLimit(`cust-wishlist:${me.id}`, 120, 10 * 60);
  const { slug, seller } = await readJson(req, schema, 1024);
  await saveProduct(me.id, slug, seller ?? null);
  return appOk({ saved: slug });
});

/** DELETE ?slug= → { removed } */
export const DELETE = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  await rateLimit(`cust-wishlist:${me.id}`, 120, 10 * 60);
  const slug = new URL(req.url).searchParams.get("slug") ?? "";
  if (!SLUG.test(slug)) throw new ApiError(400, "invalid", "That item is not valid.");
  await removeWishlistItem(me.id, slug);
  return appOk({ removed: slug });
});
