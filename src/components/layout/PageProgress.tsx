"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** A page that opens faster than this shows no bar, so quick ones don't flicker. */
const SHOW_AFTER_MS = 120;

/**
 * The thin bar at the top while the next page is on its way. Pages are made per request, so on a slow
 * network a tapped link would otherwise do nothing visible for a second. (loading.tsx files would also
 * show something, but they make a missing product answer 200 instead of 404, and hide the first page of a
 * visit behind a placeholder.) Next.js itself tells screen readers when the new page is there.
 */
const LEAVING = "riderzpro:leaving";
/** For buttons that open a page with router.push. */
export const showPageProgress = () => window.dispatchEvent(new Event(LEAVING));

export function PageProgress() {
  const here = `${usePathname()}?${useSearchParams()}`;
  const page = useRef(here);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The page that was open when the link was pressed: the bar shows until another one is. */
  const [leaving, setLeaving] = useState<string | null>(null);
  if (leaving !== null && leaving !== here) setLeaving(null);

  useEffect(() => {
    page.current = here;
    clearTimeout(timer.current);
  }, [here]);

  useEffect(() => {
    const start = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setLeaving(page.current), SHOW_AFTER_MS);
    };
    const onClick = (e: MouseEvent) => {
      // Next.js's links prevent the browser's own navigation; for any other the browser shows progress.
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || !e.defaultPrevented || a.origin !== location.origin) return;
      if (a.pathname !== location.pathname || a.search !== location.search) start();
    };
    document.addEventListener("click", onClick);
    window.addEventListener(LEAVING, start);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener("click", onClick);
      window.removeEventListener(LEAVING, start);
    };
  }, []);

  return leaving === here ? <div className="page-progress" aria-hidden="true" /> : null;
}
