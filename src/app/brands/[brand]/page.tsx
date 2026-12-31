import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs, PageHero } from "@/components/layout/PageHero";
import { SectionHead } from "@/components/ui/Section";
import { Icon } from "@/components/ui/Icon";
import { FitmentPicker } from "@/components/fitment/FitmentPicker";
import { CatalogBrowser } from "@/components/catalog/CatalogBrowser";
import { BrandStrip } from "@/components/catalog/BrandStrip";
import {
  BRANDS,
  filtersFromQuery,
  getBrand,
  sortItems,
  type CatalogQuery,
} from "@/lib/catalog";
import { CATEGORIES } from "@/lib/data/products";
import { listingOf } from "@/lib/catalog/listing";
import { rupees } from "@/lib/format";
import { listingItems } from "@/lib/server/listing";
import { breadcrumbLd, itemListLd, ldJson, pageMeta } from "@/lib/data/seo";
import { EnquiryButton } from "@/components/enquiry/Enquiry";

export function generateStaticParams() {
  return BRANDS.map((b) => ({ brand: b.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ brand: string }> }): Promise<Metadata> {
  const { brand } = await params;
  const b = getBrand(brand);
  if (!b) return {};
  return pageMeta({
    title: `${b.name}: ${b.tagline}`,
    description: b.blurb,
    path: `/brands/${b.slug}`,
  });
}

export default async function BrandPage({
  params,
  searchParams,
}: {
  params: Promise<{ brand: string }>;
  searchParams: Promise<CatalogQuery>;
}) {
  const { brand } = await params;
  const b = getBrand(brand);
  if (!b) notFound();

  const list = `brand:${b.slug}`;
  const items = (await listingItems(list)) ?? [];
  // A short range is also told in words; a long one is only the list below.
  const lines = items.length <= 24 ? items : [];
  const query = await searchParams;
  // The brand is the page, not a filter the visitor can clear.
  const filters = { ...filtersFromQuery(query), brands: [b.slug] };
  const categories = CATEGORIES.filter((c) => b.categories.includes(c.slug));

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: "Home", path: "/" }, { name: "Brands", path: "/brands" }, { name: b.name, path: `/brands/${b.slug}` }])) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(itemListLd(`${b.name} products`, sortItems(items, "popular").slice(0, 24).map((i) => ({ name: i.title, path: i.href })))) }} />
      <PageHero
        eyebrow={b.position}
        title={`${b.name.toUpperCase()}.`}
        blurb={b.blurb}
        media={b.image}
        size="sm"
        actions={
          b.storeHref
            ? [
                { href: b.storeHref, label: b.storeLabel!, variant: "primary" as const },
                { href: "#catalogue", label: "Filter the range", variant: "outline" as const },
              ]
            : [{ href: "#catalogue", label: "Browse the range", variant: "primary" as const }]
        }
      />

      <section className="border-b border-tint/8 bg-carbon">
        <div className="shell flex flex-wrap items-center gap-x-8 gap-y-3 py-5">
          <p className="flex items-center gap-2 text-xs text-ash">
            <Icon name="shield" size={14} className="text-accent" />
            {b.provenance}
          </p>
          {b.storeHref && (
            <Link href={b.storeHref} className="ml-auto text-xs text-accent underline underline-offset-4">
              Open the {b.storeLabel}
            </Link>
          )}
        </div>
      </section>

      {lines.length > 0 && (
        <section className="section pb-0" aria-labelledby="range-title">
          <div className="shell max-w-4xl">
            <h2 id="range-title" className="display-3">{b.name.toUpperCase()} PRODUCTS AT RIDERZPRO</h2>
            <p className="mt-3 text-sm leading-relaxed text-ash">Riderzpro sells {b.name} online, delivered across India:</p>
            <ul className="mt-3 space-y-2 text-sm">
              {lines.map((i) => (
                <li key={i.id}>
                  <Link href={i.href} className="font-semibold underline underline-offset-4 hover:text-accent">{i.title}</Link>
                  <span className="text-ash">
                    {i.family && i.family.cars > 1 ? `, for ${i.family.cars} car versions` : ""}
                    {i.price !== null ? `, ${i.priceFrom ? "from " : ""}${rupees(i.price)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="section" id="catalogue">
        <div className="shell">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Brands", href: "/brands" },
              { label: b.name },
            ]}
          />

          {items.length === 0 ? (
            <ImportPending name={b.name} />
          ) : (
            <>
              <div className="mb-8">
                <FitmentPicker compact />
              </div>
              <CatalogBrowser listing={listingOf(list, items, filters)} initial={filters} locked={["brands"]} showBrandOnCards={false} />
            </>
          )}
        </div>
      </section>

      {categories.length > 0 && items.length > 0 && (
        <section className="section border-t border-tint/8 bg-carbon">
          <div className="shell">
            <SectionHead
              eyebrow={`${b.name} in the shop`}
              title="Compare it against everything else"
              blurb="The same products sit in the main shop alongside every other brand, so you can judge them on price and fit rather than on the badge."
            />
            <ul className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <li key={c.slug}>
                  <Link
                    href={`/shop/${c.slug}?brand=${b.slug}`}
                    className="chip hover:border-accent hover:text-accent"
                  >
                    <Icon name="chevron" size={11} className="text-accent" />
                    {b.name} {c.name.toLowerCase()}
                  </Link>
                </li>
              ))}
              <li>
                <Link href={`/shop?brand=${b.slug}`} className="chip hover:border-accent hover:text-accent">
                  <Icon name="chevron" size={11} className="text-accent" />
                  Everything by {b.name}
                </Link>
              </li>
            </ul>
          </div>
        </section>
      )}

      <section className="section">
        <div className="shell">
          <SectionHead eyebrow="Other brands" title="Who else we stock" />
          <BrandStrip exclude={[b.slug]} />
        </div>
      </section>
    </>
  );
}

/**
 * A registered brand with nothing published yet. Says so plainly rather than
 * rendering an empty grid — and never implies a catalogue that isn't there.
 */
function ImportPending({ name }: { name: string }) {
  return (
    <div className="card p-8 md:p-10">
      <p className="eyebrow">Catalogue import in progress</p>
      <p className="mt-3 font-display text-2xl font-extrabold uppercase tracking-[-0.02em]">
        {name} isn&apos;t listed online yet.
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ash">
        Nothing goes live here until every SKU carries a verified price and a manufacturer image, so
        the range isn&apos;t published yet. Ask us and we&apos;ll quote you against the current price list.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <EnquiryButton topic="product" message={`Hi Riderzpro, I'm looking for ${name} products. What do you have?`} className="btn btn-primary btn-sm">
          Ask
        </EnquiryButton>
        <Link href="/shop" className="btn btn-outline btn-sm">
          Browse the full shop
        </Link>
      </div>
    </div>
  );
}
