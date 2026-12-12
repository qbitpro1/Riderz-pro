import { clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { z } from "@/lib/zod";
import { listingSchema, photoIdsSchema, saveListing } from "@/lib/server/catalog-admin";
import { requireAdmin } from "@/lib/server/admin-auth";
import { listCatalogAdmin } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

/** GET ?q=&brand=&filter=&page= → { rows, total, counts } the catalogue as stored. Catalogue role. */
export const GET = route(async (req: Request) => {
  await requireAdmin("catalog");
  const u = new URL(req.url);
  return ok(await listCatalogAdmin({ q: u.searchParams.get("q") ?? undefined, brand: u.searchParams.get("brand") ?? undefined, filter: u.searchParams.get("filter") ?? undefined, page: Number(u.searchParams.get("page") ?? 1) || 1 }));
});

const createSchema = z.object({ listing: listingSchema, photos: photoIdsSchema });

/**
 * POST { listing, photos } → { slug, created } adds a product to Riderzpro's own range (live at once),
 * or updates the product that has the same SKU. Catalogue role.
 */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  const me = await requireAdmin("catalog");
  const { listing, photos } = await readJson(req, createSchema, 256 * 1024);
  return ok(await saveListing(listing, photos.length ? photos : null, me.email, clientIp(req)), 201);
});
