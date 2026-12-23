import { createHash } from "node:crypto";
import { listingItems } from "@/lib/server/listing";
import { fail } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/**
 * All products of a listing page, for its filters and "Show more" (?list=shop, ?list=department:interior …).
 * The browser keeps its copy but asks each time; while nothing changed the answer is a short 304.
 */
export async function GET(req: Request) {
  try {
    const items = await listingItems(new URL(req.url).searchParams.get("list") ?? "");
    if (!items) return Response.json({ ok: false, error: "not_found", message: "There is no such list." }, { status: 404 });
    const body = JSON.stringify({ ok: true, items });
    const etag = `"${createHash("sha1").update(body).digest("base64url")}"`;
    const headers = { "Content-Type": "application/json", "Cache-Control": "private, no-cache", ETag: etag };
    // A server in front that compresses the answer marks the tag as weak (W/"…").
    if ((req.headers.get("if-none-match") ?? "").includes(etag)) return new Response(null, { status: 304, headers });
    return new Response(body, { headers });
  } catch (err) {
    return fail(err);
  }
}
