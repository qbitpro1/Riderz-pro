import { googleProductsXml } from "@/lib/data/google-products";
import { catalogSnapshot } from "@/lib/server/catalog";

// Today's prices and stock, not those of the build.
export const dynamic = "force-dynamic";

/** The product file Google Merchant Center fetches every day. */
export async function GET() {
  const snap = await catalogSnapshot().catch(() => null);
  const file = snap && googleProductsXml([...snap.details.values()], snap.families);
  // Never an empty file: Google would take every product down. After an error it keeps yesterday's.
  if (!file?.count) return new Response("Try again later.", { status: 503, headers: { "Retry-After": "600", "Cache-Control": "no-store" } });
  return new Response(file.body, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=600", "X-Robots-Tag": "noindex" },
  });
}
