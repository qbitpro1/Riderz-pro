import { sql } from "@/lib/db/client";
import { appOk, appRoute, bearerToken, requireAppCustomer } from "@/lib/server/app/http";
import { rateLimit, readJson } from "@/lib/server/http";
import { sha256 } from "@/lib/server/security";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const schema = z.object({ token: z.string().regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$/, "Not a push address"), platform: z.enum(["android", "ios"]) });

/** PUT { token, platform } → order updates go to this phone, until it signs out. */
export const PUT = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  await rateLimit(`app-push:${me.id}`, 60, 60 * 60);
  const { token, platform } = await readJson(req, schema, 1024);
  // The same phone may have belonged to another account before.
  await sql(
    `INSERT INTO app_push_tokens (token, customer_id, session_hash, platform) VALUES ($1, $2, $3, $4)
     ON CONFLICT (token) DO UPDATE SET customer_id = EXCLUDED.customer_id, session_hash = EXCLUDED.session_hash, platform = EXCLUDED.platform, updated_at = now()`,
    [token, me.id, sha256(bearerToken(req)!), platform],
  );
  return appOk({ on: true });
});

/** DELETE → no more messages to this phone. */
export const DELETE = appRoute(async (req) => {
  await requireAppCustomer(req);
  await sql("DELETE FROM app_push_tokens WHERE session_hash = $1", [sha256(bearerToken(req)!)]);
  return appOk({ on: false });
});
