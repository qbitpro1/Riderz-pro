"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { rupees } from "@/lib/format";
import type { CoverLook } from "@/lib/data/cover-looks";

const EVERY = 3800;

/**
 * The home page's covers section: one cover at a time under a spotlight, in light rain, changing colour by itself
 * until the shopper picks one. Still when the phone asks for less motion, and it only runs while it is on screen.
 */
export function CoverSpotlight({ looks }: { looks: CoverLook[] }) {
  const [at, setAt] = useState(0);
  const [auto, setAuto] = useState(true);
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!auto || !seen || looks.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setAt((n) => (n + 1) % looks.length), EVERY);
    return () => clearInterval(t);
  }, [auto, seen, looks.length]);

  const now = looks[at];
  const pick = (n: number) => {
    setAuto(false);
    setAt(n);
  };
  const groups = [
    { name: "Car covers", list: looks.filter((l) => l.vehicle === "car") },
    { name: "Bike covers", list: looks.filter((l) => l.vehicle === "bike") },
  ].filter((g) => g.list.length > 0);

  return (
    <div ref={box} data-theme="dark" data-run={seen ? "" : undefined} className="cover-stage relative grid overflow-hidden border border-tint/10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="relative z-10 order-2 p-5 pt-0 md:p-8 lg:order-1 lg:self-center lg:p-12">
        <p className="eyebrow text-accent">Riderzpro covers</p>
        <h2 className="display-2 mt-3 text-balance">Rain, dust, sun. Covered.</h2>
        <p className="mt-3 min-h-[3.25rem] text-sm text-ash md:text-base" aria-live={auto ? "off" : "polite"}>
          <span className="font-semibold text-chalk">{now.title}</span>, made for {now.models} {now.vehicle} models.{" "}
          <span className="whitespace-nowrap">
            {now.from ? "From " : ""}
            <span className="font-bold text-chalk tnum">{rupees(now.price)}</span>
            {now.mrp !== null && <span className="ml-1.5 text-dim line-through tnum">{rupees(now.mrp)}</span>}
          </span>
        </p>
        {groups.map((g) => (
          <div key={g.name} className="mt-4">
            <p className="label">{g.name}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {g.list.map((l) => {
                const n = looks.indexOf(l);
                return (
                  <button key={l.href} type="button" aria-pressed={n === at} onClick={() => pick(n)} className={`chip min-h-11 px-3.5 text-xs ${n === at ? "chip-active" : ""}`}>
                    <span aria-hidden className="mr-2 inline-block h-3.5 w-3.5 rounded-full border border-white/40" style={{ background: l.swatch }} />
                    {l.colour}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <Link href={now.href} className="btn btn-accent mt-6">
          Choose your {now.vehicle} model
          <Icon name="arrow" size={16} />
        </Link>
      </div>
      <div className="relative order-1 aspect-[4/3] overflow-hidden lg:order-2 lg:aspect-auto lg:min-h-[30rem]">
        <span aria-hidden className="cover-rain" />
        {looks.map((l, n) => (
          <div key={l.href} aria-hidden={n !== at} className={`cover-look ${n === at ? "cover-look-on" : ""}`}>
            <Image src={l.image} alt={`${l.title} on a ${l.vehicle}`} fill sizes="(min-width:1024px) 52vw, 92vw" className="object-contain object-center" />
          </div>
        ))}
        <span aria-hidden key={at} className="cover-shine" />
      </div>
    </div>
  );
}
