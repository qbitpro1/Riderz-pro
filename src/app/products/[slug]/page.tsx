import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogCard } from "@/components/catalog/CatalogCard";
import { Breadcrumbs } from "@/components/layout/PageHero";
import { BuyBox } from "@/components/product/BuyBox";
import { bySize, leadSlug, sameCar, vehicleWord } from "@/lib/catalog/family";
import { FitsYourCar } from "@/components/product/FitsYourCar";
import { ProductDetails } from "@/components/product/ProductDetails";
import { ProductGallery } from "@/components/product/ProductGallery";
import { RecentlyViewed } from "@/components/product/RecentlyViewed";
import { breadcrumbLd, clip, ldJson, pageTitle } from "@/lib/data/seo";
import { fullName, imageUrl, modelMeta, productDescription, productLd, sellable } from "@/lib/data/product-ld";
import { SHELVES, groupPageHref, shelfHref } from "@/lib/data/shelves";
import { shelfText } from "@/lib/data/shelf-texts";
import { ColourTable } from "@/components/product/ColourTable";
import { GuideLinks } from "@/components/blog/GuideLinks";
import { SITE } from "@/lib/data/site";
import { DEPARTMENT_BY_SLUG, departmentHref } from "@/lib/data/taxonomy";
import { familyOf, getProductDetail, relatedProducts } from "@/lib/server/catalog";
import { VariantPicker } from "@/components/product/VariantPicker";
import { publicStore } from "@/lib/server/marketplace";
import { storeHref } from "@/lib/vendor/types";
import { productReviews } from "@/lib/server/reviews";
import { ReviewCard } from "@/components/community/Cards";
import { productHref } from "@/lib/store/types";

// Products come from the database (catalog_products): each page is rendered on request, and a
// product the admin hid or never added is a plain 404.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const d = await getProductDetail(slug);
  if (!d) return {};
  // One of a listing's many cars and colours: its name says which, and the long SKU would push that out of the title.
  const code = d.variant?.car ? null : d.code;
  const title = code && !d.title.includes(code) ? `${d.title} (${code})` : d.title;
  const members = await familyOf(slug);
  // The colours of one cover share one page in search: its first colour, which is titled for all of them.
  const model = modelMeta(d, members);
  const description = clip(model?.description ?? d.summary ?? productDescription(d));
  return {
    title: model ? pageTitle(model.title) : pageTitle(d.variant?.car ? d.title.replace(/^Riderzpro\s+/i, "") : fullName(d), code),
    description,
    alternates: { canonical: productHref(leadSlug(members, d)) },
    openGraph: {
      // Next's OpenGraph typings have no "product" type.
      type: "website",
      url: productHref(slug),
      siteName: SITE.name,
      locale: "en_IN",
      title,
      description,
      images: d.images[0] ? [imageUrl(d.images[0])] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: d.images[0] ? [imageUrl(d.images[0])] : undefined,
    },
    ...(d.indexable ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const detail = await getProductDetail(slug);
  if (!detail) notFound();

  const [related, reviews, members, store] = await Promise.all([relatedProducts(slug, 8), productReviews(slug, 6), familyOf(slug), publicStore("riderzpro")]);
  const department = DEPARTMENT_BY_SLUG[detail.department];

  const schema = productLd(detail, members);
  const shelf = SHELVES.find((s) => s.department === detail.department && s.group === detail.group && (!s.subs || (detail.variant && /\bcovers?\b/i.test(detail.variant.familyName) && s.slug === `${vehicleWord(detail.variant.familyName)}-covers`)));
  const trail = [
    { name: "Home", path: "/" },
    { name: "Shop", path: "/shop" },
    { name: department.name, path: departmentHref(detail.department) },
    shelf ? { name: shelf.name, path: shelfHref(shelf) } : { name: detail.groupName, path: groupPageHref(detail.department, detail.group) },
  ];
  const colours = detail.variant?.car && detail.variant.colour ? sameCar(members, detail).filter((m) => m.indexable) : [];

  return (
    <>
      {schema && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(schema) }} />}
      <script
        type="application/ld+json"
        // Google wants addresses it can show; a filtered shelf is not one, so it is left out.
        dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([...trail.filter((s) => !s.path.includes("?")), { name: detail.title, path: productHref(slug) }])) }}
      />

      <section className="pt-20 md:pt-28">
        <div className="shell">
          <Breadcrumbs
            items={trail.map((s) => ({ label: s.name, href: s.path }))}
          />

          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-12">
            <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
              <ProductGallery images={detail.images} brandName={detail.brandName} />
            </div>
            <div className="min-w-0">
              <BuyBox detail={detail} picker={<VariantPicker detail={detail} members={members} />} />
              {store?.house && (
                <p className="mt-4 text-sm text-ash">
                  Sold by <Link href={storeHref(store.slug)} className="font-semibold text-chalk underline underline-offset-4 hover:text-accent">{store.name}</Link>
                </p>
              )}
              <div className="mt-6">
                <FitsYourCar fitment={detail.fitment} title={detail.title} code={detail.code} madeFor={detail.variant?.car && !bySize(detail.variant.familyName) ? { name: detail.variant.car, vehicle: vehicleWord(detail.variant.familyName) } : null} />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="shell">
          <ProductDetails detail={detail} />
        </div>
      </section>

      {(colours.length > 1 || shelf) && (
        <section className="section border-t border-tint/8">
          <div className={`shell grid gap-10 ${colours.length > 1 && shelf ? "lg:grid-cols-2" : ""}`}>
            {colours.length > 1 && <ColourTable members={colours} current={slug} />}
            {shelf && <GuideLinks slugs={shelfText(shelf).guides} title="Read before you buy" />}
          </div>
        </section>
      )}

      {reviews.length > 0 && (
        <section className="section border-t border-tint/8" aria-labelledby="reviews-title">
          <div className="shell">
            <h2 id="reviews-title" className="eyebrow">
              Customer reviews · {detail.rating?.toFixed(1)} / 5 from {detail.reviews} review{detail.reviews === 1 ? "" : "s"}
            </h2>
            <ul className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {reviews.map((r) => (
                <li key={r.id}>
                  <ReviewCard review={r} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="section border-t border-tint/8 bg-carbon">
          <div className="shell">
            <h2 className="eyebrow">You may also like</h2>
            <ul className="rail mt-4">
              {related.map((item) => (
                <li key={item.id} className="w-[46vw] max-w-[15rem]">
                  <CatalogCard item={item} sizes="240px" />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <RecentlyViewed
        current={{ slug, title: detail.title, price: sellable(detail) ? detail.price : null, image: detail.images[0] ?? null }}
      />
    </>
  );
}
