"use client"; // its links are menu data the header has loaded already; as a server component they came with every page again

import { STUDIO_SERVICES_LIVE } from "@/lib/data/studio";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Icon } from "@/components/ui/Icon";
import { SITE } from "@/lib/data/site";
import { LANDING_MODELS } from "@/lib/data/vehicles";
import { DEPARTMENT_MENUS, PARTNERS_NAV, SERVICES_NAV, SHOP_BY_LINKS, hasOe, type LiveGroups } from "@/lib/data/nav";

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Shop",
    links: DEPARTMENT_MENUS.map((d) => ({ label: d.label, href: d.href })),
  },
  { title: "Shop by", links: SHOP_BY_LINKS },
  { title: "Services", links: SERVICES_NAV.links },
  { title: "Partners", links: [...PARTNERS_NAV.links, { label: "Offline Store login", href: "/vendor/offline-store" }] },
  {
    title: "Support",
    links: [
      { label: "Contact", href: "/contact" },
      { label: "FAQ", href: "/faq" },
      { label: "Blog & guides", href: "/blog" },
      { label: "Track Order", href: "/track-order" },
      { label: "Shipping", href: "/support/shipping" },
      { label: "Returns", href: "/support/returns" },
      { label: "Warranty", href: "/support/warranty" },
      { label: "Why Riderzpro", href: "/why-riderzpro" },
      { label: "Privacy Policy", href: "/legal/privacy" },
      { label: "Terms of Service", href: "/legal/terms" },
    ],
  },
];

export function Footer({ liveGroups }: { liveGroups?: LiveGroups }) {
  return (
    <footer className="relative mt-px border-t border-tint/8 bg-carbon">
      {/* Below lg the bottom nav (64px) and any sticky action bar (--sticky-bar-h) overlay the page end. */}
      <div className="shell py-12 max-lg:pb-[calc(3rem+64px+var(--sticky-bar-h,0px)+env(safe-area-inset-bottom))] md:py-16 max-lg:md:pb-[calc(4rem+64px+var(--sticky-bar-h,0px)+env(safe-area-inset-bottom))]">
        <div className="grid gap-10 lg:grid-cols-[1fr_2.6fr]">
          <div>
            <Logo className="h-28" of="riderzpro-logo" />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-ash">
              Car and bike accessories from our own range, known brands and approved sellers.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <a href={SITE.phoneHref} className="btn btn-outline btn-sm">
                <Icon name="phone" size={14} />
                {SITE.phone}
              </a>
              <a href={`mailto:${SITE.email}`} className="btn btn-outline btn-sm">
                <Icon name="mail" size={14} />
                {SITE.email}
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 xl:grid-cols-5">
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <p className="mb-4 font-display text-[11px] font-bold uppercase tracking-[0.18em] text-dim">
                  {col.title}
                </p>
                <ul className="md:space-y-2.5">
                  {col.links.filter((l) => !l.href.endsWith("oe=1") || hasOe(liveGroups)).map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className="foot-link">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 border-t border-tint/8 pt-8">
          <p className="mb-4 font-display text-[11px] font-bold uppercase tracking-[0.18em] text-dim">
            Popular accessory pages
          </p>
          <ul className="flex flex-wrap gap-x-5 md:gap-y-2">
            {LANDING_MODELS.map((m) => (
              <li key={m.slug}>
                <Link href={`/accessories/${m.slug}`} className="foot-link foot-link-small">
                  {m.name} accessories
                </Link>
              </li>
            ))}
            {STUDIO_SERVICES_LIVE && (
              <li>
                <Link href="/car-modification" className="foot-link foot-link-small">
                  Car modification near me
                </Link>
              </li>
            )}
          </ul>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-tint/8 pt-6 text-xs text-dim md:flex-row md:items-center md:justify-between">
          <p suppressHydrationWarning>
            © {new Date().getFullYear()} {SITE.name}. All rights reserved.
          </p>
          {STUDIO_SERVICES_LIVE && <p>Modifications are carried out in line with the Central Motor Vehicles Rules.</p>}
        </div>
      </div>
    </footer>
  );
}

