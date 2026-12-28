import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GuideLinks } from "@/components/blog/GuideLinks";
import { CatalogBrowser } from "@/components/catalog/CatalogBrowser";
import { filtersFromQuery, sortItems, type CatalogQuery } from "@/lib/catalog";
import { listingOf } from "@/lib/catalog/listing";
import { SHELVES, findShelf, shelfHref } from "@/lib/data/shelves";
import { shelfText } from "@/lib/data/shelf-texts";
import { DEPARTMENT_BY_SLUG, departmentHref } from "@/lib/data/taxonomy";
import { breadcrumbLd, itemListLd, ldJson, pageMeta } from "@/lib/data/seo";
import { coverModels } from "@/lib/server/catalog";
import { listingItems } from "@/lib/server/listing";
import { productHref } from "@/lib/store/types";

type Params = Promise<{ category: string; type: string }>;

export const generateStaticParams = () => SHELVES.map((s) => ({ category: s.department, type: s.slug }));

/** The covers' models: bikes on the bike shelf, cars on the car shelf, none anywhere else. */
const modelsOn = (slug: string) => (slug === "bike-covers" ? coverModels("bike") : slug === "car-covers" ? coverModels("car") : Promise.resolve([]));

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { category, type } = await params;
  const shelf = findShelf(category, type);
  if (!shelf) return {};
  const text = shelfText(shelf);
  const models = (await modelsOn(shelf.slug)).length;
  return pageMeta({
    title: text.title.replace("for {models} Models", models > 1 ? `for ${models} Models` : "by Model"),
    description: text.description,
    path: shelfHref(shelf),
  });
}

export default async function ShelfPage({ params, searchParams }: { params: Params; searchParams: Promise<CatalogQuery> }) {
  const { category, type } = await params;
  const shelf = findShelf(category, type);
  if (!shelf) notFound();
  const list = `shelf:${shelf.department}/${shelf.slug}`;
  const items = (await listingItems(list)) ?? [];
  // An empty shelf is no page: it comes back with its first product.
  if (items.length === 0) notFound();

  const text = shelfText(shelf);
  const department = DEPARTMENT_BY_SLUG[shelf.department];
  const filters = { ...filtersFromQuery(await searchParams), categories: [shelf.department] };
  const models = await modelsOn(shelf.slug);
  const trail = [
    { name: "Home", path: "/" },
    { name: department.name, path: departmentHref(shelf.department) },
    { name: shelf.name, path: shelfHref(shelf) },
  ];
  const products = models.length > 0 ? models.map((m) => ({ name: `${m.title}`, path: productHref(m.slug) })) : sortItems(items, "popular").slice(0, 24).map((i) => ({ name: i.title, path: i.href }));

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd(trail)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(itemListLd(shelf.name, products)) }} />
      <CatalogBrowser
        listing={listingOf(list, items, filters)}
        initial={filters}
        locked={["categories"]}
        vehicleBar={shelf.slug !== "bike-covers" && shelf.slug !== "dash-cams"}
        header={{ crumbs: trail.map((t) => ({ label: t.name, href: t.path })), title: shelf.name }}
      />

      {models.length > 0 && (
        <section className="section border-t border-tint/8 bg-carbon" aria-labelledby="models">
          <div className="shell">
            <h2 id="models" className="display-3">{shelf.name} by model</h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ash md:text-base">Open your model to see its colours, price and stock.</p>
            <ul className="mt-6 columns-2 gap-x-6 sm:columns-3 lg:columns-4">
              {models.map((m) => (
                <li key={m.slug} className="break-inside-avoid">
                  <Link href={productHref(m.slug)} className="flex min-h-11 items-center text-sm leading-snug text-ash hover:text-accent hover:underline md:min-h-9">{m.car}</Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="section border-t border-tint/8" aria-labelledby="help">
        <div className="shell grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
          <div>
            <h2 id="help" className="display-3">{text.heading}</h2>
            <dl className="mt-6 space-y-6">
              {text.points.map((p) => (
                <div key={p.h}>
                  <dt className="font-display text-base font-bold">{p.h}</dt>
                  <dd className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ash md:text-base">{p.p}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="space-y-8">
            <GuideLinks slugs={text.guides} title="Read before you buy" />
            <div>
              <h2 className="font-display text-lg font-bold">See also</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {text.see.map((s) => (
                  <li key={s.href}><Link href={s.href} className="chip min-h-11 px-4 hover:border-accent hover:text-accent">{s.label}</Link></li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
