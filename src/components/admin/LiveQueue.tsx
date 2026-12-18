"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/vendor/client";
import { usePoll } from "@/lib/client/hooks";

type Live = { kyc: number; products: number; stamp: string };

const EVERY_MS = 10_000;

/**
 * Keeps an admin page up to date with the seller queues: every 10 seconds (while the tab is open)
 * it asks /api/admin/live, and when a seller has submitted, edited or withdrawn something it
 * refreshes the page and says what is waiting. Nothing to set up; no reload needed.
 */
export function LiveQueue() {
  const router = useRouter();
  const last = useRef<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [online, setOnline] = useState(true);

  usePoll(async (signal) => {
    try {
      const live = await api<Live>("/api/admin/live");
      setOnline(true);
      if (last.current !== null && last.current !== live.stamp) {
        router.refresh();
        const parts = [
          live.products ? `${live.products} seller product${live.products === 1 ? "" : "s"}` : null,
          live.kyc ? `${live.kyc} seller application${live.kyc === 1 ? "" : "s"}` : null,
        ].filter(Boolean);
        setNote(`Updated ${new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}: ${parts.length ? `${parts.join(" and ")} waiting` : "nothing waiting"}.`);
      }
      last.current = live.stamp;
    } catch {
      if (!signal.aborted) setOnline(false);
    }
  }, EVERY_MS);

  return (
    <p role="status" aria-live="polite" className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ash">
      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-semibold ${online ? "border-accent/40 text-chalk" : "border-tint/20 text-dim"}`}>
        <span aria-hidden className={`size-1.5 rounded-full ${online ? "bg-accent" : "bg-dim"}`} />
        {online ? "Live" : "Reconnecting…"}
      </span>
      <span>{note ?? "New seller products and applications appear here by themselves."}</span>
    </p>
  );
}
