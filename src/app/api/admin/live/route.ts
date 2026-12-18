import { sqlOne } from "@/lib/db/client";
import { ok, route } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/admin-auth";

export const dynamic = "force-dynamic";

/**
 * GET → what is waiting for the admin team right now: seller applications and seller products
 * (new or edited). `stamp` changes whenever anything in either queue changes, so the admin pages
 * (components/admin/LiveQueue.tsx) refresh themselves when a seller submits something.
 */
export const GET = route(async () => {
  await requireAdmin("sellers");
  const r = await sqlOne<{ kyc: string; products: string; stamp: string | null }>(
    `SELECT
       (SELECT count(*) FROM vendors WHERE status IN ('submitted','under_review')) AS kyc,
       (SELECT count(*) FROM vendor_products WHERE status = 'pending_review' OR (status = 'live' AND pending_revision IS NOT NULL)) AS products,
       greatest(
         (SELECT max(updated_at) FROM vendors WHERE status IN ('submitted','under_review')),
         (SELECT max(updated_at) FROM vendor_products WHERE status = 'pending_review' OR pending_revision IS NOT NULL)
       )::text AS stamp`,
  );
  const kyc = Number(r?.kyc ?? 0);
  const products = Number(r?.products ?? 0);
  return ok({ kyc, products, stamp: `${kyc}:${products}:${r?.stamp ?? ""}` });
});
