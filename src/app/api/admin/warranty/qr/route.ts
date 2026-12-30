import { SITE } from "@/lib/data/site";
import { requireAdmin } from "@/lib/server/admin-auth";
import { ApiError, fail } from "@/lib/server/http";
import { qrPng } from "@/lib/server/upi";
import { isShop } from "@/lib/warranty/types";

export const dynamic = "force-dynamic";

/** GET ?from=meesho → a PNG of the QR code for the card in packs sold there. Always the live address, for printing. */
export async function GET(req: Request) {
  try {
    await requireAdmin("customers");
    const from = new URL(req.url).searchParams.get("from");
    if (!isShop(from)) throw new ApiError(400, "invalid", "Choose where the packs are sold.");
    const png = await qrPng(`${SITE.url}/warranty?from=${from}`);
    return new Response(new Uint8Array(png), {
      headers: { "Content-Type": "image/png", "Content-Disposition": `attachment; filename="riderzpro-warranty-qr-${from}.png"`, "Cache-Control": "private, max-age=3600" },
    });
  } catch (err) {
    return fail(err);
  }
}
