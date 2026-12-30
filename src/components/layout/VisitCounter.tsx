"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { countedPath } from "@/lib/visits";

/**
 * Tells our own server that a page was opened (POST /api/visits), for Admin → Website. Nothing is stored in the
 * browser. The first page also says where the visitor came from and how long it took to load.
 */
export function VisitCounter() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    const path = countedPath(pathname);
    if (!path || path === last.current || navigator.webdriver) return;
    const first = last.current === null;
    const send = () => {
      last.current = path;
      const nav = first ? (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined) : undefined;
      const ms = nav && nav.loadEventEnd > 0 ? Math.round(nav.loadEventEnd) : undefined;
      const body = JSON.stringify({ path, ...(first ? { referrer: document.referrer.slice(0, 500), first: true } : {}), ...(ms ? { ms } : {}) });
      fetch("/api/visits", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
    };
    // After the page has loaded and settled: counting never slows it, and the loading time is known.
    let timer = 0;
    const wait = () => {
      timer = window.setTimeout(send, 800);
    };
    if (document.readyState === "complete") wait();
    else window.addEventListener("load", wait, { once: true });
    return () => {
      window.removeEventListener("load", wait);
      window.clearTimeout(timer);
    };
  }, [pathname]);

  return null;
}
