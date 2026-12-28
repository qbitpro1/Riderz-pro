import { STUDIO_WORK, STUDIO_SERVICES_LIVE } from "@/lib/data/studio";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogBrowser } from "@/components/catalog/CatalogBrowser";
import { SectionHead } from "@/components/ui/Section";
import { Icon } from "@/components/ui/Icon";
import { CATEGORIES, getCategory, type CategorySlug } from "@/lib/data/products";
import { filtersFromQuery, sortItems, type CatalogQuery } from "@/lib/catalog";
import { listingOf } from "@/lib/catalog/listing";
import { listingItems } from "@/lib/server/listing";
import { breadcrumbLd, itemListLd, ldJson, pageMeta } from "@/lib/data/seo";

/** What a department is in search results. The page itself keeps its own name and line. */
const SEARCH: Record<string, { title: string; description: string }> = {
  interior: { title: "Car Interior Accessories: Seat Covers, Mats & More", description: "Car interior accessories online: seat covers and floor mats by car model, steering covers, neck cushions, sunshades and ambient lighting. Delivery across India." },
  exterior: { title: "Car Exterior Accessories: Side Steps, Visors, Spoilers", description: "Car exterior accessories online: side steps, door visors, roof rails, spoilers and number plate frames. Check what is listed for your car and see the price." },
  multimedia: { title: "Car Audio & Multimedia: Speakers, Amplifiers, Stereos", description: "Car speakers, subwoofers, amplifiers, Android stereos, dash cams and wiring from RECOIL, Blaupunkt and Riderzpro. Filter by speaker size, brand and price." },
  "covers-guards": { title: "Car Covers & Bike Covers Online, by Model", description: "Car body covers and bike covers made for your model: water-resistant, UV protection, in silver, black, grey, camouflage and 2-in-1. Pick your car or bike." },
  utilities: { title: "Car Utility Accessories: Organisers, Holders, Care", description: "Useful car accessories online: phone holders, boot organisers, tyre inflators, dusters, microfibre cloths and air purifiers, with prices and delivery across India." },
  "off-roading": { title: "Off-Road Accessories: Recovery, Winch, Lift Kits", description: "Off-road accessories for 4x4s and SUVs in India: recovery boards, winches, rock sliders, snorkels, roof racks and lift kits. See which car each one is listed for." },
  lighting: { title: "Car Lights: LED Bulbs, Fog Lamps, Projectors & Bars", description: "Car lighting online: projector headlamps, fog lamps, DRL and indicator strips, LED bulbs and light bars, with prices and the cars they are listed for." },
  accessories: { title: "Performance Parts & More Car Accessories", description: "Air filters, intakes, exhausts, brakes and suspension parts, plus travel add-ons for your car. Prices and the cars each part is listed for." },
};

export function generateStaticParams() {
  return CATEGORIES.map((c) => ({ category: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  const cat = getCategory(category);
  if (!cat) return {};
  // Canonical ignores ?group= / ?oe= / ?max= / ?sort= so every filtered view consolidates here.
  return pageMeta({
    ...(SEARCH[cat.slug] ?? { title: `${cat.name}: Car Accessories Online`, description: cat.blurb }),
    path: `/shop/${cat.slug}`,
  });
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ category: string }>;
  searchParams: Promise<CatalogQuery>;
}) {
  const { category } = await params;
  const cat = getCategory(category);
  if (!cat) notFound();

  const slug = cat.slug as CategorySlug;
  const list = `department:${slug}`;
  const items = (await listingItems(list)) ?? [];
  // The category is the page; everything else stays a filter the visitor owns.
  const filters = { ...filtersFromQuery(await searchParams), categories: [slug] };

  // Types we have listed, then the rest of the category's range, deduplicated.
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i.sub, (counts.get(i.sub) ?? 0) + 1);
  const subcategoryChips = [
    ...[...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count, listed: true })),
    ...cat.subcategories
      .filter((s) => !counts.has(s) && (STUDIO_SERVICES_LIVE || !STUDIO_WORK.has(s)))
      .map((name) => ({ name, count: 0, listed: false })),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: "Home", path: "/" }, { name: "Shop", path: "/shop" }, { name: cat.name, path: `/shop/${cat.slug}` }])) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(itemListLd("Products", sortItems(items, "popular").slice(0, 24).map((i) => ({ name: i.title, path: i.href })))) }} />
      <CatalogBrowser
        listing={listingOf(list, items, filters)}
        initial={filters}
        locked={["categories"]}
        vehicleBar
        header={{
          crumbs: [
            { label: "Home", href: "/" },
            { label: cat.name, href: `/shop/${cat.slug}` },
          ],
          title: cat.name,
        }}
      />

      <section className="section border-t border-tint/8 bg-carbon">
        <div className="shell">
          <SectionHead
            eyebrow={`${cat.name} range`}
            title="Everything in this category"
            blurb="Listed online or not, we stock or source all of it. Ask us for anything you can't find here."
          />
          {/* A type we actually have listed links into the filtered grid. One we
              stock but haven't listed stays a plain chip rather than a link to
              an empty result. */}
          <ul className="flex flex-wrap gap-2">
            {subcategoryChips.map((s) =>
              s.listed ? (
                <li key={s.name}>
                  <Link
                    href={`/shop/${cat.slug}?sub=${encodeURIComponent(s.name)}`}
                    className="chip hover:border-accent hover:text-accent"
                  >
                    <Icon name="chevron" size={11} className="text-accent" />
                    {s.name}
                    <span className="text-dim tnum">{s.count}</span>
                  </Link>
                </li>
              ) : (
                <li key={s.name} className="chip text-dim">
                  {s.name}
                </li>
              ),
            )}
          </ul>
        </div>
      </section>
    </>
  );
}
