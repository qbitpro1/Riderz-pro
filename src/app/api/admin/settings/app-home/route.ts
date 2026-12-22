import { APP_HOME_SECTIONS, NOTICE_MAX, readAppHome, type AppHomeSectionId } from "@/lib/app-home";
import { requireAdmin } from "@/lib/server/admin-auth";
import { clientIp, guardMutation, ok, readJson, route } from "@/lib/server/http";
import { setAppHome } from "@/lib/server/site-settings";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const ids = APP_HOME_SECTIONS.map((s) => s.id) as [AppHomeSectionId, ...AppHomeSectionId[]];
const schema = z.object({
  sections: z.array(z.object({ id: z.enum(ids), on: z.boolean() })).max(ids.length),
  notice: z.string().trim().max(NOTICE_MAX, `Keep the notice under ${NOTICE_MAX} characters`).nullable(),
});

/** PUT { sections, notice } → how the buyer app's home screen is arranged. Audit-logged. */
export const PUT = route(async (req: Request) => {
  guardMutation(req);
  const me = await requireAdmin("catalog");
  const home = readAppHome(await readJson(req, schema, 4 * 1024));
  await setAppHome(home, me, clientIp(req));
  return ok(home);
});
