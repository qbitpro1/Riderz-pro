import { requireAdmin } from "@/lib/server/admin-auth";
import { toCsv } from "@/lib/server/csv";
import { fail } from "@/lib/server/http";
import { audit } from "@/lib/server/vendors";
import { offersList } from "@/lib/server/warranty";
import { indiaDay, productLabel, shopLabel } from "@/lib/warranty/types";

export const dynamic = "force-dynamic";

/** GET → the people who agreed to offers, as CSV. Nobody else's number is ever in this file. */
export async function GET() {
  try {
    const me = await requireAdmin("reports");
    const people = await offersList();
    await audit({ type: "admin", id: me.email }, "warranty.offers_csv", { detail: { people: people.length } });
    const rows = [
      ["Name", "WhatsApp number", "Vehicle", "Product", "Bought from", "Bought on", "Agreed to offers on"],
      ...people.map((p) => [p.name, `91${p.phone}`, p.vehicle, p.productName ?? productLabel(p.product), shopLabel(p.boughtFrom), p.boughtOn, indiaDay(new Date(p.offersAt!))]),
    ];
    return new Response(toCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="riderzpro-whatsapp-offers-${indiaDay()}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return fail(err);
  }
}
