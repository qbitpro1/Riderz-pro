import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { rateLimit, readJson } from "@/lib/server/http";
import { reverseGeocode } from "@/lib/server/tracking-geo";
import { latSchema, lngSchema } from "@/lib/tracking/schemas";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const schema = z.object({ lat: latSchema, lng: lngSchema });

/**
 * POST { lat, lng } → { address | null }: the address at the shopper's own position, for "Detect my location".
 * Nothing is stored. null when the lookup fails: the shopper types it instead.
 */
export const POST = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  await rateLimit(`geo-reverse:${me.id}`, 10, 10 * 60);
  const { lat, lng } = await readJson(req, schema, 1024);
  return appOk({ address: await reverseGeocode({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) }) });
});
