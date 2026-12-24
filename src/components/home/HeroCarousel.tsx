"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

/** A new slide every 3 seconds: the wait, plus the half second or so the slide before it took to move in. */
const EVERY = 2400;

/**
 * Scroll-snap hero. The slides are server-rendered and passed in as children;
 * this only adds prev/next, dots and the active index, and moves on every 3 seconds. It waits while a mouse,
 * finger or keyboard is on it, while it is off screen, and for good once paused or when less motion is asked for.
 */
export function HeroCarousel({ children, labels }: { children: ReactNode[]; labels: string[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const count = labels.length;
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  /** On screen, and nobody is busy with it. */
  const free = useRef({ seen: true, hover: false, focus: false, touch: false });

  const sync = useCallback(() => {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    setActive(Math.min(count - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))));
  }, [count]);

  useEffect(() => {
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [sync]);

  const go = (i: number) => {
    const el = track.current;
    if (!el) return;
    const next = (i + count) % count;
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setStill(mq.matches);
    read();
    mq.addEventListener("change", read);
    const io = new IntersectionObserver(([e]) => (free.current.seen = e.isIntersecting), { threshold: 0.4 });
    if (box.current) io.observe(box.current);
    return () => {
      mq.removeEventListener("change", read);
      io.disconnect();
    };
  }, []);

  // `active` restarts the 3 seconds, so a slide the shopper chose is shown for just as long.
  useEffect(() => {
    if (paused || still || count < 2) return;
    const t = setInterval(() => {
      const f = free.current;
      const el = track.current;
      if (!el || !f.seen || f.hover || f.focus || f.touch || document.hidden) return;
      el.scrollTo({ left: ((active + 1) % count) * el.clientWidth, behavior: "smooth" });
    }, EVERY);
    return () => clearInterval(t);
  }, [active, paused, still, count]);

  const arrow =
    "flex h-11 w-11 items-center justify-center border border-tint/30 bg-void/60 backdrop-blur hover:border-accent hover:text-accent";

  return (
    <div
      ref={box}
      onPointerEnter={(e) => (free.current.hover = e.pointerType === "mouse")}
      onPointerLeave={() => (free.current.hover = false)}
      onTouchStart={() => (free.current.touch = true)}
      onTouchEnd={() => (free.current.touch = false)}
      onTouchCancel={() => (free.current.touch = false)}
      onFocus={(e) => (free.current.focus = e.target.matches(":focus-visible"))}
      onBlur={() => (free.current.focus = false)}
      data-theme="dark"
      className="relative bg-void"
      role="group"
      aria-roledescription="carousel"
      aria-label="Featured collections"
    >
      <div
        ref={track}
        onScroll={sync}
        tabIndex={0}
        aria-label="Featured collections, scroll sideways"
        className="rail !gap-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        {children.map((slide, i) => (
          <div
            key={labels[i]}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}: ${labels[i]}`}
            className="w-full"
          >
            {slide}
          </div>
        ))}
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 md:bottom-8">
        <div className="shell flex items-center justify-between">
          <div className="pointer-events-auto flex items-center">
            {labels.map((l, i) => (
              <button
                key={l}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show slide ${i + 1}: ${l}`}
                aria-current={i === active}
                className="flex h-11 w-8 items-center justify-center"
              >
                <span className={`block h-1 transition-all ${i === active ? "w-6 bg-accent" : "w-3 bg-tint/40"}`} />
              </button>
            ))}
          </div>
          <div className="pointer-events-auto flex gap-2">
            {!still && count > 1 && (
              <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? "Play the slides" : "Pause the slides"} className={arrow}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
                  {paused ? <path d="M3 1l9 6-9 6z" /> : <path d="M2 1h3.5v12H2zM8.5 1H12v12H8.5z" />}
                </svg>
              </button>
            )}
            <button type="button" onClick={() => go(active - 1)} aria-label="Previous slide" className={arrow}>
              <Icon name="arrow" size={18} className="rotate-180" />
            </button>
            <button type="button" onClick={() => go(active + 1)} aria-label="Next slide" className={arrow}>
              <Icon name="arrow" size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
