import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/layout/PageHero";
import { SectionHead } from "@/components/ui/Section";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import { BrandStrip } from "@/components/catalog/BrandStrip";
import { BRAND_STORES, BRANDS } from "@/lib/catalog";
import { productCount } from "@/lib/catalog/family";
import { liveVendorItems } from "@/lib/server/marketplace";
import { catalogSnapshot } from "@/lib/server/catalog";
import { CATEGORIES } from "@/lib/data/products";
import { breadcrumbLd, itemListLd, ldJson, pageMeta } from "@/lib/data/seo";

export const metadata: Metadata = pageMeta({
  title: "Car Accessories by Brand: Accufit, Motherson, RECOIL, Autoform",
  description:
    "Every brand Riderzpro stocks in one place. Accufit floor mats and mud flaps, Motherson door visors and LED bulbs, RECOIL and Blaupunkt car audio, Autoform seat covers, Qubo dash cams and the Riderzpro range.",
  path: "/brands",
});

export default async function BrandsPage() {
  const [{ each, totals: CATALOG_TOTALS }, sellers] = await Promise.all([catalogSnapshot(), liveVendorItems()]);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: "Home", path: "/" }, { name: "Brands", path: "/brands" }])) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(itemListLd("Brands", BRANDS.map((b) => ({ name: b.name, path: `/brands/${b.slug}` })))) }} />
      <PageHero
        eyebrow="Shop by brand"
        title="The brands we stand behind"
        blurb="Each brand keeps its own store, with its own catalogue and its own sourcing trail. They also all feed one shop — so you can filter across every brand at once, or stay inside just one."
        media="showroomRed"
        size="sm"
        actions={[
          { href: "/shop", label: "Browse the full shop", variant: "primary" },
          { href: "#brands", label: "See every brand", variant: "outline" },
        ]}
      >
        <dl className="mt-8 grid max-w-2xl grid-cols-2 gap-x-6 gap-y-5 border-t border-tint/12 pt-6 md:grid-cols-4">
          <Stat value={String(BRANDS.length)} label="Brands stocked" />
          <Stat value={(CATALOG_TOTALS.products + productCount(sellers)).toLocaleString("en-IN")} label="Products listed" />
          <Stat value={String(CATALOG_TOTALS.subcategories)} label="Product types" />
          <Stat value={String(BRAND_STORES.length)} label="Standalone stores" />
        </dl>
      </PageHero>

      <section className="section" id="brands">
        <div className="shell">
          <SectionHead
            eyebrow="Every brand"
            title="Pick a brand"
            blurb="Brand pages show the whole range with the same filters as the shop. The brand stores go further — sourcing notes, series guides and the manufacturer's own data."
          />
          <BrandStrip />
        </div>
      </section>

      <section className="section border-y border-tint/8 bg-carbon">
        <div className="shell">
          <SectionHead
            eyebrow="Brand stores"
            title="The deep catalogues"
            blurb="Two brands are big enough to warrant a store of their own. Both stay exactly where they are — the shop filters are an additional way in, not a replacement."
          />
          <ul className="grid gap-3 md:grid-cols-2">
            {BRAND_STORES.map((b, i) => (
              <li key={b.slug}>
                <Reveal delay={i * 60} className="h-full">
                  <div className="card flex h-full flex-col p-6">
                    <p className="eyebrow">{b.position}</p>
                    <p className="mt-2 font-display text-3xl font-extrabold uppercase tracking-[-0.03em]">{b.name}</p>
                    <p className="mt-3 text-sm leading-relaxed text-ash">{b.blurb}</p>
                    <p className="mt-4 text-xs leading-relaxed text-dim">{b.provenance}</p>
                    <div className="mt-auto flex flex-wrap gap-3 pt-6">
                      <Link href={b.storeHref!} className="btn btn-primary btn-sm">
                        {b.storeLabel}
                        <Icon name="arrow" size={14} />
                      </Link>
                      <Link href={`/brands/${b.slug}`} className="btn btn-outline btn-sm">
                        Filter in the shop
                        <span className="text-dim tnum">({each.filter((i) => i.brand === b.slug).length})</span>
                      </Link>
                    </div>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="shell">
          <SectionHead
            eyebrow="Or shop by what it does"
            title="Brand is just one filter"
            blurb="Inside a category, brand is just another filter — products are ranked on fit and price rather than on whose name is on the box."
          />
          <ul className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <li key={c.slug}>
                <Link href={`/shop/${c.slug}`} className="chip hover:border-accent hover:text-accent">
                  <Icon name="chevron" size={11} className="text-accent" />
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <dt className="font-display text-3xl font-extrabold tnum md:text-4xl">{value}</dt>
      <dd className="mt-1 text-[11px] uppercase tracking-[0.14em] text-dim">{label}</dd>
    </div>
  );
}
