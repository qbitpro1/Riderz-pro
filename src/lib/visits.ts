/** What is written down about a visit to a page (Admin → Website). Client-safe; no personal details. */

/** Pages that are not the shop: the team, sellers, riders and shop screens are not visitors. */
const NOT_COUNTED = /^\/(admin|vendor|rider|store|api)(\/|$)/;
/** Below these an address can name an order, a person or a sign-in link: only the section is kept. */
const PRIVATE = /^\/(account|track-order)(\/|$)/;

/** The page to count, or null: "/products/car-cover?x=1" → "/products/car-cover", "/account/orders/RZP-1" → "/account". */
export function countedPath(pathname: string): string | null {
  const path = pathname.split(/[?#]/)[0]!.replace(/(.)\/+$/, "$1");
  if (!/^\/(?!\/)[\w\-/.%~]*$/.test(path) || path.length > 160 || NOT_COUNTED.test(path)) return null;
  return PRIVATE.exec(path) ? `/${path.split("/")[1]}` : path;
}

const NAMED: [RegExp, string][] = [
  [/(^|\.)google\./, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)(duckduckgo\.com|yahoo\.com|ecosia\.org)$/, "Other search"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "Facebook"],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, "WhatsApp"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com)$/, "AI assistants"],
];

/** Where a visit came from: a name we know, else the other site's host. Null: from within the site, or unusable. */
export function sourceOf(referrer: string, ownHost: string): string | null {
  if (!referrer) return "Direct";
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "Direct";
  }
  if (!host || host === ownHost.split(":")[0]!.replace(/^www\./, "")) return null;
  // The last match wins: gemini.google.com is an assistant, not a search.
  return [...NAMED].reverse().find(([re]) => re.test(host))?.[1] ?? host.slice(0, 60);
}

export type Device = "phone" | "tablet" | "computer";
export function deviceOf(userAgent: string): Device {
  if (/iPad|Tablet|Android(?!.*Mobile)/i.test(userAgent)) return "tablet";
  return /Mobi|iPhone|Android/i.test(userAgent) ? "phone" : "computer";
}

/** Search engines, link previews, monitors and scripts are not people. */
export const isBot = (userAgent: string): boolean =>
  userAgent.length < 20 || /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|monitor|uptime|curl|wget|python|node-fetch|axios|okhttp|java\//i.test(userAgent);
