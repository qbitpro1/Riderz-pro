import { appOk, appRoute, bearerToken, requireAppCustomer } from "@/lib/server/app/http";
import { endAllCustomerSessions, endAppSession } from "@/lib/server/customers";

export const dynamic = "force-dynamic";

/** POST → signs this phone out. ?everywhere=1 ends every session of the account, the website's too. */
export const POST = appRoute(async (req) => {
  if (new URL(req.url).searchParams.get("everywhere") === "1") {
    await endAllCustomerSessions((await requireAppCustomer(req)).id, "app");
  } else {
    const token = bearerToken(req);
    if (token) await endAppSession(token);
  }
  return appOk({ signedOut: true });
});
