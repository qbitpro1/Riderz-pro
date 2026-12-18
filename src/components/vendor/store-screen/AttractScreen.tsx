"use client";

import Image from "next/image";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Armchair, BadgeCheck, BadgePercent, Camera, Clock, Hand, Lightbulb, Package, Shield, Speaker, SprayCan } from "lucide-react";
import { fileHref } from "@/lib/vendor/types";
import { StoreMark } from "./parts";
import type { ScreenProduct, ScreenStore } from "./types";

const SLIDE_MS = 5500;

/**
 * THE ATTRACT SCREEN
 *
 * Shown when the screen opens and after an unattended order resets. A light showroom
 * stage with the store's name, logo and hours, the seller's offer of the day, a slow crossfade of featured product photos
 * (with a gentle Ken Burns drift), category shortcuts and one big "Touch to explore".
 * Touching anywhere starts; the shortcuts start inside that category.
 */
export function AttractScreen({
  store,
  products,
  groups,
  leaving,
  onStart,
  seller,
}: {
  store: ScreenStore;
  products: ScreenProduct[];
  groups: { slug: string; name: string; count: number }[];
  leaving: boolean;
  onStart: (group?: string) => void;
  seller: ReactNode;
}) {
  // Featured photos: products with a photo, best first (the server already ranks them), one per category before repeats.
  const featured = useMemo(() => {
    const withPhoto = products.filter((p) => p.images.length > 0);
    const seen = new Set<string>();
    const first: ScreenProduct[] = [];
    const rest: ScreenProduct[] = [];
    for (const p of withPhoto) (seen.has(p.group) ? rest : first).push(p);
    for (const p of first) seen.add(p.group);
    return [...first, ...rest].slice(0, 6);
  }, [products]);

  const [pos, setPos] = useState({ cur: 0, prev: -1 });
  const slide = pos.cur;
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (featured.length < 2 || paused) return;
    const t = window.setInterval(() => setPos((s) => ({ cur: (s.cur + 1) % featured.length, prev: s.cur })), SLIDE_MS);
    return () => window.clearInterval(t);
  }, [featured.length, paused]);
  useEffect(() => {
    const onVis = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const shortcuts = groups.slice(0, 4);
  // "Indus Enterprises" → "Indus " + "Enterprises" (the verified tick follows the last word).
  const cut = store.name.trimEnd().lastIndexOf(" ") + 1;
  const nameHead = store.name.slice(0, cut);
  const nameTail = store.name.trimEnd().slice(cut);

  return (
    <div
      className={`fixed inset-0 z-40 overflow-hidden bg-carbon transition-[opacity,transform] duration-500 ease-out ${
        leaving ? "pointer-events-none scale-[1.02] opacity-0" : "opacity-100"
      }`}
      onClick={() => onStart()}
      role="region"
      aria-label={`${store.name}, welcome`}
    >
      <div className="relative flex h-full flex-col landscape:wide:flex-row">
        {/* Photo stage: the product photos are shot on white, so they blend into the backdrop. */}
        <div className="relative order-2 min-h-[28dvh] flex-1 overflow-hidden bg-[#f3f4f5] max-sm:hidden landscape:wide:order-1">
          {featured.length === 0 ? (
            <div className="grid h-full place-items-center">
              <StoreMark store={store} className="h-40 w-40" text="text-7xl" />
            </div>
          ) : (
            featured.map((p, i) => (
              <div
                key={p.id}
                aria-hidden={i !== slide}
                className={`absolute inset-0 transition-opacity duration-[1600ms] ease-in-out ${i === slide ? "opacity-100" : "opacity-0"}`}
              >
                {/* The drift restarts when a slide returns as the current one, and keeps going while it fades out. */}
                {/* The backdrop sits on this layer too: the drift's transform isolates blending from the stage behind it. */}
                <div className={`absolute inset-0 bg-[#f3f4f5] ${i === slide || i === pos.prev ? "ss-kb" : ""}`}>
                  <Image
                    src={fileHref(p.images[0])}
                    alt=""
                    fill
                    sizes="(min-width:1024px) 58vw, 100vw"
                    priority={i < 2}
                    className={`object-contain p-[8%] mix-blend-multiply ${store.offer ? "sm:pt-[max(8%,clamp(7rem,19dvh,11rem))]" : ""}`}
                  />
                </div>
              </div>
            ))
          )}
          {featured.length > 1 && (
            <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 gap-2" aria-hidden>
              {featured.map((p, i) => (
                <span key={p.id} className={`h-1.5 rounded-full transition-all duration-700 ${i === slide ? "w-10 bg-chalk" : "w-3 bg-tint/20"}`} />
              ))}
            </div>
          )}
          {/* The seller's offer of the day: a sign on the stage, above the photos. */}
          {store.offer && (
            <div className="ss-rise absolute inset-x-[clamp(0.75rem,3vw,2.5rem)] top-[clamp(0.75rem,3dvh,2.5rem)] hidden justify-start [animation-delay:360ms] sm:flex">
              <div className="flex max-w-xl items-center gap-[clamp(0.75rem,1.5vw,1.25rem)] rounded-2xl border border-accent/20 bg-void/95 p-[clamp(0.75rem,1.8dvh,1.25rem)] pr-[clamp(1rem,2vw,1.75rem)] shadow-lg backdrop-blur">
                <span className="grid h-[clamp(2.75rem,6dvh,3.75rem)] w-[clamp(2.75rem,6dvh,3.75rem)] shrink-0 place-items-center rounded-xl bg-accent text-on-accent">
                  <BadgePercent size={28} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold uppercase tracking-[0.16em] text-accent wide:text-sm">Today&apos;s offer</span>
                  <span className="mt-0.5 line-clamp-3 text-pretty font-display text-[clamp(1.05rem,min(1.8vw,3dvh),1.6rem)] font-bold leading-snug tracking-tight text-chalk">
                    {store.offer}
                  </span>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Words: spacing and type follow the screen height too, so "Touch to explore" always fits on screen. */}
        <div className="ss-hide-bar order-1 flex min-h-0 flex-col justify-between max-sm:flex-1 gap-[clamp(0.75rem,3dvh,2rem)] overflow-y-auto p-[clamp(1rem,4dvh,2.5rem)] landscape:wide:order-2 landscape:wide:w-[54%] landscape:lg:w-[max(42%,30rem)] landscape:wide:px-[clamp(2rem,4vw,5rem)] landscape:wide:py-[clamp(1.25rem,5dvh,5rem)]">
          <div className="ss-rise">
            <div className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4">
                <StoreMark store={store} className="h-14 w-14 wide:h-16 wide:w-16" text="text-2xl" />
                <div className="min-w-0">
                  <p className="font-display text-xl font-extrabold leading-tight tracking-tight text-chalk wide:text-2xl">
                    {nameHead}
                    {/* The tick stays with the last word, so it never wraps onto a line of its own. */}
                    <span className="whitespace-nowrap">
                      {nameTail}
                      {store.verified && <BadgeCheck size={20} aria-label="Riderzpro verified seller" className="ml-1.5 inline-block fill-verified align-[-2px] text-on-verified" />}
                    </span>
                  </p>
                  <p className="text-sm font-medium leading-snug text-ash wide:text-base">
                    {[store.address ?? store.city, store.verified && "Riderzpro verified seller"].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </div>
              <div onClick={(e) => e.stopPropagation()}>{seller}</div>
            </div>
            <p className="mt-[clamp(0.5rem,1.5dvh,1rem)] flex min-w-0 items-start gap-2 text-sm font-semibold leading-snug text-ash wide:text-base">
              <Clock size={18} aria-hidden className="mt-[0.1em] shrink-0 text-accent" />
              <span className="line-clamp-2">{store.hours}</span>
            </p>
            {store.offer && (
              <p className="mt-3 flex items-start gap-2.5 rounded-xl border border-accent/20 bg-void p-3 sm:hidden">
                <BadgePercent size={22} aria-hidden className="mt-0.5 shrink-0 text-accent" />
                <span className="min-w-0">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.16em] text-accent">Today&apos;s offer</span>
                  <span className="line-clamp-3 text-base font-bold leading-snug text-chalk">{store.offer}</span>
                </span>
              </p>
            )}
          </div>

          <div className="ss-rise [animation-delay:120ms]">
            <p className="mb-[clamp(0.5rem,2dvh,1rem)] text-sm font-bold uppercase tracking-[0.2em] text-accent wide:text-base">Offline Store</p>
            <h2 className="text-balance font-display text-[clamp(1.9rem,min(5.4vw,6.6dvh),5.25rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-chalk">
              {products.length > 0 ? "Everything in stock." : "Coming soon."}
              <br />
              <span className="text-dim">{products.length > 0 ? "Right at your fingertips." : "Our products will appear here."}</span>
            </h2>
          </div>

          <div className="ss-rise space-y-[clamp(0.75rem,2.5dvh,1.25rem)] [animation-delay:240ms]">
            {shortcuts.length > 0 && (
              <div className="grid grid-cols-2 gap-3 wide:gap-4" onClick={(e) => e.stopPropagation()}>
                {shortcuts.map((g) => {
                  const Icon = groupIcon(`${g.slug} ${g.name}`.toLowerCase());
                  return (
                    <button
                      key={g.slug}
                      type="button"
                      onClick={() => onStart(g.slug)}
                      className="flex min-h-[clamp(3.5rem,9dvh,6rem)] flex-col items-start gap-1.5 rounded-2xl bg-void px-3 py-2.5 text-left sm:flex-row sm:items-center sm:gap-3 sm:px-4 shadow-sm transition-transform duration-200 active:scale-[0.97] wide:px-5"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent sm:h-12 sm:w-12">
                        <Icon size={22} aria-hidden />
                      </span>
                      <span className="w-full min-w-0">
                        <span className="line-clamp-2 block text-base font-bold leading-tight text-chalk sm:text-lg">{g.name}</span>
                        <span className="tnum text-sm text-ash">{g.count} in store</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              data-autofocus
              onClick={(e) => {
                e.stopPropagation();
                onStart();
              }}
              className="relative flex h-[clamp(3.75rem,11dvh,6rem)] w-full shrink-0 items-center justify-center gap-3 rounded-full bg-accent font-display text-xl font-extrabold tracking-tight text-on-accent shadow-lg transition-transform duration-200 active:scale-[0.98] wide:text-2xl"
            >
              <span aria-hidden className="ss-breathe absolute inset-0 rounded-full bg-accent" />
              <Hand size={28} aria-hidden className="relative" />
              <span className="relative">Touch to explore</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** An icon for a category shortcut, by its group slug and name (lower case). */
function groupIcon(key: string) {
  if (/seat|cushion|mat|steering|ortho/.test(key)) return Armchair;
  if (/camera|dash/.test(key)) return Camera;
  if (/speaker|stereo|sub|amp|processor|display|installation|audio/.test(key)) return Speaker;
  if (/light|lamp|led|fog/.test(key)) return Lightbulb;
  if (/guard|protect|film|cover/.test(key)) return Shield;
  if (/care|clean|polish|wash/.test(key)) return SprayCan;
  return Package;
}
