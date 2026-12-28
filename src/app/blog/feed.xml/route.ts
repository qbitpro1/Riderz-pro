import { rssFeed } from "@/lib/blog/feed";

// The articles are part of the build, so the feed is made once with it.
export const dynamic = "force-static";

export function GET() {
  return new Response(rssFeed(), { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
