import { absUrl } from "@/lib/data/seo";
import { SITE } from "@/lib/data/site";
import { ARTICLES, articleHref, isoDate, TOPICS } from "./index";

/** The feed's address, for the <head> of the blog's pages. */
export const FEED = { "application/rss+xml": "/blog/feed.xml" };

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rfc822 = (day: string) => new Date(isoDate(day)).toUTCString();

/** The blog as an RSS 2.0 feed. */
export function rssFeed(): string {
  const items = ARTICLES.map(
    (a) => `    <item>
      <title>${xml(a.title)}</title>
      <link>${absUrl(articleHref(a.slug))}</link>
      <guid isPermaLink="true">${absUrl(articleHref(a.slug))}</guid>
      <pubDate>${rfc822(a.date)}</pubDate>
      <category>${xml(TOPICS[a.topic])}</category>
      <description>${xml(a.description)}</description>
    </item>`,
  ).join("\n");
  const last = ARTICLES.map((a) => a.updated ?? a.date).sort().at(-1)!;
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(SITE.name)} guides</title>
    <link>${absUrl("/blog")}</link>
    <atom:link href="${absUrl("/blog/feed.xml")}" rel="self" type="application/rss+xml"/>
    <description>Guides on car and bike covers, mats, seat covers and car audio.</description>
    <language>en-in</language>
    <lastBuildDate>${rfc822(last)}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}
