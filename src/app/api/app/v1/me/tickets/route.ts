import { ticketSchema } from "@/lib/account/schemas";
import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { createTicket, listCustomerTickets } from "@/lib/server/customers";
import { readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** GET → { tickets }: messages to support and their replies. */
export const GET = appRoute(async (req) => appOk({ tickets: await listCustomerTickets((await requireAppCustomer(req)).id) }));

/** POST { name, mobile, email?, orderNumber?, topic, body } → 201 { ticket: { id } } */
export const POST = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  return appOk({ ticket: await createTicket(await readJson(req, ticketSchema, 16 * 1024), me.id) }, 201);
});
