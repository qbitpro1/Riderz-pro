/**
 * STUDIO SERVICES (PPF, audio installation, custom interiors)
 *
 * These pages describe work done in our own studio. Until the owner confirms the studio is taking
 * bookings, they stay reachable by link but are left out of the menus, the home page, site search,
 * the sitemap and search engines (robots.txt). Set NEXT_PUBLIC_STUDIO_SERVICES_LIVE=true on the
 * server and rebuild to show them everywhere again.
 */
export const STUDIO_SERVICES_LIVE = process.env.NEXT_PUBLIC_STUDIO_SERVICES_LIVE === "true";

export const STUDIO_PATHS = ["/ppf", "/audio", "/interiors"] as const;

/** True for a link to a studio page while those pages are hidden. */
export function studioHidden(href: string): boolean {
  if (STUDIO_SERVICES_LIVE) return false;
  const path = href.replace(/^https?:\/\/[^/]+/, "");
  return STUDIO_PATHS.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}#`) || path.startsWith(`${p}?`));
}

/** Drops links to hidden studio pages from a list. */
export const withoutHiddenStudio = <T extends { href: string }>(links: T[]): T[] => links.filter((l) => !studioHidden(l.href));
