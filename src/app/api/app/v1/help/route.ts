import { FAQ_GROUPS } from "@/lib/data/faq";
import { LEGAL_POLICIES, SUPPORT_POLICIES } from "@/lib/data/policies";
import { SITE } from "@/lib/data/site";
import { TICKET_TOPICS } from "@/lib/account/topics";
import { appCached, appRoute } from "@/lib/server/app/http";
import { shownDelivery } from "@/lib/server/site-settings";
import { withDelivery } from "@/lib/store/shipping";

export const dynamic = "force-dynamic";

/** GET → { help: { faq, policies, topics } }: the website's own answers and policy pages, and what a message can be about. */
export const GET = appRoute(async (req) =>
  appCached(
    req,
    { help: {
      faq: withDelivery(FAQ_GROUPS, await shownDelivery()).map((g) => ({ title: g.title, items: g.items.map(({ q, a }) => ({ q, a })) })),
      policies: [...SUPPORT_POLICIES.map((p) => ({ title: p.title, url: `${SITE.url}/support/${p.slug}` })), ...LEGAL_POLICIES.map((p) => ({ title: p.title, url: `${SITE.url}/legal/${p.slug}` }))],
      topics: TICKET_TOPICS,
    } },
    60 * 60,
  ),
);
