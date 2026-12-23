"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { showPageProgress } from "@/components/layout/PageProgress";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { searchAll, type SearchEntry, type SearchIndex } from "@/lib/search/match";

/* Fetched once per visit, the first time the panel opens, and shared by every
   later open. A failed fetch is forgotten so the next open can retry. */
let indexRequest: Promise<SearchIndex> | null = null;

function loadIndex(): Promise<SearchIndex> {
  indexRequest ??= fetch("/search-index.json")
    .then((res) => {
      if (!res.ok) throw new Error(`Search index: HTTP ${res.status}`);
      return res.json() as Promise<SearchIndex>;
    })
    .catch((err) => {
      indexRequest = null;
      throw err;
    });
  return indexRequest;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function SearchPanel({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [index, setIndex] = useState<SearchIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    loadIndex().then(
      (data) => live && setIndex(data),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  /* Dialog behaviour, as in MobileDrawer: Escape closes, Tab stays inside, body
     scroll is locked and its previous value restored, focus returns to the opener. */
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panel.current) return;
      const els = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (els.length === 0) return;
      const first = els[0];
      const last = els[els.length - 1];
      const cur = document.activeElement;
      if (!panel.current.contains(cur)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && cur === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && cur === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      opener?.focus?.();
    };
  }, []);

  const { results, close, corrected } = useMemo(() => searchAll(index?.entries ?? [], q, 9), [index, q]);
  const shopHref = `/shop?q=${encodeURIComponent(q.trim().slice(0, 80))}`;

  // Enter, or the phone keyboard's search key: everything that matches, in the shop.
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (q.trim().length < 2) return;
    showPageProgress();
    router.push(shopHref);
    onClose();
  }

  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label="Search Riderzpro"
      className="fixed inset-0 z-[70] flex flex-col bg-void/95 backdrop-blur-xl"
    >
      <form role="search" onSubmit={submit} className="shell flex items-center gap-3 py-4">
        <Icon name="search" size={20} className="text-dim" />
        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          maxLength={80}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search your car, accessory or modification..."
          aria-label="Search Riderzpro"
          className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-dim [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close search"
          className="grid h-10 w-10 place-items-center text-ash transition-colors hover:text-chalk"
        >
          <Icon name="close" size={22} />
        </button>
      </form>

      <div className="hairline" />

      <div className="shell flex-1 overflow-y-auto py-6">
        {q.length < 2 ? (
          <>
            {index && (
              <>
                <p className="eyebrow mb-4">Search by brand</p>
                <ul className="mb-8 grid gap-px overflow-hidden border border-tint/8 bg-tint/8 sm:grid-cols-2 lg:grid-cols-4">
                  {index.brands.map((b) => (
                    <li key={b.slug} className="bg-void">
                      <Link
                        href={b.href}
                        onClick={onClose}
                        className="group flex items-center justify-between gap-3 p-4 transition-colors hover:bg-tint/4"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-display text-base font-extrabold uppercase tracking-[-0.02em] group-hover:text-accent">
                            {b.name}
                          </span>
                          <span className="block text-[11px] text-dim tnum">
                            {b.count > 0 ? `${b.count} products` : "Coming soon"}
                          </span>
                        </span>
                        <Icon name="arrow" size={15} className="shrink-0 text-dim group-hover:text-accent" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {index && index.suggestions.length > 0 && <p className="eyebrow mb-4">Try a search</p>}
            <div className="flex flex-wrap gap-2">
              {index?.suggestions.map((s) => (
                <button key={s} type="button" onClick={() => setQ(s)} className="chip hover:border-accent hover:text-accent">
                  {s}
                </button>
              ))}
            </div>
          </>
        ) : !index ? (
          <div className="py-10 text-center">
            <p className="text-sm text-ash">
              {failed ? "Search couldn’t load. Check your connection and try again." : "Searching…"}
            </p>
          </div>
        ) : results.length === 0 ? (
          <div className="py-10 text-center">
            <p className="font-display text-lg uppercase">Nothing matched “{q}”</p>
            <p className="mt-2 text-sm text-ash">Try fewer or other words, or ask.</p>
            <AskAi q={q} onNavigate={onClose} />
            {close.length > 0 && (
              <div className="mt-8 text-left">
                <p className="eyebrow mb-2">The closest we have</p>
                <ul className="divide-y divide-tint/8">
                  {close.map((r) => (
                    <ResultRow key={r.id} entry={r} onNavigate={onClose} />
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <>
            {corrected && (
              <p className="mb-2 text-sm text-ash">
                Showing results for <strong className="font-semibold text-chalk">{corrected}</strong>
              </p>
            )}
            <ul className="divide-y divide-tint/8">
              {results.map((r) => (
                <ResultRow key={r.id} entry={r} onNavigate={onClose} />
              ))}
            </ul>
            <Link href={shopHref} onClick={onClose} className="btn btn-outline btn-sm mt-5 mr-5">
              All products for “{q.trim().slice(0, 40)}”
            </Link>
            <AskAi q={q} onNavigate={onClose} />
          </>
        )}
      </div>
    </div>
  );
}

/** Hands the search words to the AI assistant ("seat covers for my Creta under 8000"). */
function AskAi({ q, onNavigate }: { q: string; onNavigate: () => void }) {
  return (
    <Link
      href={`/assistant?q=${encodeURIComponent(q.trim().slice(0, 300))}`}
      onClick={onNavigate}
      className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-accent underline underline-offset-4"
    >
      Ask the AI assistant about “{q.trim().slice(0, 60)}”
    </Link>
  );
}

function ResultRow({ entry, onNavigate }: { entry: SearchEntry; onNavigate: () => void }) {
  return (
    <li>
      <Link
        href={entry.href}
        onClick={onNavigate}
        className="group flex items-center justify-between gap-4 py-3.5 transition-colors hover:text-accent"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{entry.title}</span>
          <span className="block truncate text-xs text-dim">{entry.meta}</span>
        </span>
        <span className="flex shrink-0 items-center gap-3">
          <span className="chip">{entry.kind}</span>
          <Icon name="arrow" size={16} className="text-dim transition-colors group-hover:text-accent" />
        </span>
      </Link>
    </li>
  );
}
