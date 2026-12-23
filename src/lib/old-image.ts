import { MEDIA_BY_OLD_ID } from "./media";

/** Sizes the website asked for until 23 December 2026, and the size (next.config.ts) that takes their place. */
const NEW_WIDTH: Record<string, string> = { "64": "128", "96": "128", "200": "256", "320": "420", "360": "420", "750": "828", "1080": "1200", "1920": "1600" };

/**
 * A page that was open before the photo sizes changed keeps asking for the old ones as it is scrolled,
 * and saved pages and search engines do so for longer. The address that answers such a request, or null
 * for a request that needs no change. Used by src/proxy.ts.
 */
export function currentImageUrl(search: URLSearchParams): string | null {
  const q = new URLSearchParams(search);
  const w = q.get("w") ?? "";
  if (NEW_WIDTH[w]) q.set("w", NEW_WIDTH[w]);
  if (/^(60|68|72)$/.test(q.get("q") ?? "")) q.set("q", "75");
  // The stock photos came from Unsplash; they are in public/media now.
  const id = /^https:\/\/images\.unsplash\.com\/([\w-]+)/.exec(q.get("url") ?? "")?.[1];
  const own = id && MEDIA_BY_OLD_ID.get(id);
  if (own) q.set("url", own);
  return q.toString() === new URLSearchParams(search).toString() ? null : `/_next/image?${q}`;
}
