import { DISPATCH_PROMISE, freeDeliveryLine } from "@/lib/store/shipping";
import { shownDelivery } from "@/lib/server/site-settings";
import { STUDIO_SERVICES_LIVE, withoutHiddenStudio } from "@/lib/data/studio";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { Photo } from "@/components/ui/Photo";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHead, SectionFootLink } from "@/components/ui/Section";
import { HeroCarousel } from "@/components/home/HeroCarousel";
import { FirstOrderBanner } from "@/components/home/FirstOrderBanner";
import { publicCoupons } from "@/lib/server/coupons";
import { couponOffer } from "@/lib/coupons/types";
import { CatalogCard } from "@/components/catalog/CatalogCard";
import { BrandStrip } from "@/components/catalog/BrandStrip";
import { FitmentPicker } from "@/components/fitment/FitmentPicker";
import { ReviewCard } from "@/components/community/Cards";
import { sortItems } from "@/lib/catalog";
import { products } from "@/lib/catalog/family";
import { catalogSnapshot, countWhere } from "@/lib/server/catalog";
import { CoverSpotlight } from "@/components/home/CoverSpotlight";
import { coverLooks } from "@/lib/data/cover-looks";
import { coversOnSale, homeSlides } from "@/lib/data/home-slides";
import { COLLECTIONS } from "@/lib/data/collections";
import { groupPageHref } from "@/lib/data/shelves";
import {
  DEPARTMENTS,
  DEPARTMENT_BY_SLUG,
  departmentHref,
  oeHref,
  type DepartmentSlug,
} from "@/lib/data/taxonomy";
import { approvedReviews, siteStats } from "@/lib/server/reviews";
import { liveVendorItems } from "@/lib/server/marketplace";
import { LANDING_MODELS } from "@/lib/data/vehicles";
import { paysCash } from "@/lib/payments/ways";
import { ReviewAsk } from "@/components/account/ReviewAsk";
import { GuideLinks } from "@/components/blog/GuideLinks";
import { rupees } from "@/lib/format";
import { pageMeta } from "@/lib/data/seo";

export async function generateMetadata(): Promise<Metadata> {
  const free = freeDeliveryLine(await shownDelivery());
  return pageMeta({
    title: "Riderzpro: Car & Bike Accessories, Covers, Mats & Audio",
    description:
      "Car covers and bike covers made for your model, seat covers, floor mats, car audio and lighting. " +
      (paysCash() ? `Cash on delivery, and ${free.replace("Free", "free")} in India.` : `${free} in India.`),
    path: "/",
  });
}

/** The coupon for new customers: one use each. */
const FIRST_ORDER_CODE = "NEW100";

const SERVICES = withoutHiddenStudio([
  { href: "/ppf", label: "Paint protection film" },
  { href: "/audio", label: "Audio installation" },
  { href: "/body-kits", label: "Body kits" },
]);

const WHY = [
  {
    title: "One cart for every brand",
    body: "Riderzpro's own range next to Accufit, Motherson, RECOIL, Autoform, Blaupunkt and Qubo, and products from approved sellers.",
  },
  {
    title: "Refund if it doesn't fit",
    body: "If a part we confirmed for your car doesn't fit, we collect it at our cost and refund you in full.",
  },
  {
    title: "A bill with every order",
    body: "It is in My orders once your order is delivered, ready to print or save.",
  },
  {
    title: "Approved sellers only",
    body: "Marketplace products come from sellers we check and approve before they can list.",
  },
];

export default async function HomePage() {
  /* ---- everything below is computed from the catalogue in the database; nothing is typed in ---- */
  const [snap, REVIEWS, STATS, SELLER_ITEMS, delivery, coupons] = await Promise.all([catalogSnapshot(), approvedReviews(6), siteStats(), liveVendorItems(), shownDelivery(), publicCoupons().catch(() => [])]);
  const CATALOG = snap.items;
  // Newest admin-approved products from approved sellers (liveVendorItems is newest first); none, no row.
  const fromSellers = SELLER_ITEMS.slice(0, 12);
  const lowest = new Map<DepartmentSlug, number>();
  const groupCount = new Map<string, number>();
  for (const i of CATALOG) {
    if (i.price !== null) {
      const cur = lowest.get(i.category);
      if (cur === undefined || i.price < cur) lowest.set(i.category, i.price);
    }
    const k = `${i.category}/${i.group}`;
    groupCount.set(k, (groupCount.get(k) ?? 0) + (i.family?.members ?? 1));
  }

  // Busiest groups, at most two per department so the row isn't one aisle.
  const perDept = new Map<string, number>();
  const needs = DEPARTMENTS.flatMap((d) =>
    d.groups.map((g) => ({ d, g, n: groupCount.get(`${d.slug}/${g.slug}`) ?? 0 })),
  )
    .filter((x) => x.n > 0 && x.g.slug !== "more")
    .sort((a, b) => b.n - a.n)
    .filter((x) => {
      const used = perDept.get(x.d.slug) ?? 0;
      if (used >= 2) return false;
      perDept.set(x.d.slug, used + 1);
      return true;
    })
    .slice(0, 8);

  // What can be bought today (while only covers are on sale, the covers), at the top of the page.
  // Covers have their own row above it.
  const covers = coversOnSale(CATALOG);
  const looks = coverLooks(covers);
  const onSale = sortItems(
    CATALOG.filter((i) => i.buyable && i.price !== null && !covers.includes(i)),
    "popular",
  ).slice(0, 12);

  const bestsellers = sortItems(
    CATALOG.filter((i) => i.bestseller),
    "popular",
  ).slice(0, 12);

  // Gone from the page as soon as the code is paused, hidden or used up on Admin → Coupons.
  const firstOrder = coupons.find((c) => c.code === FIRST_ORDER_CODE);

  const SLIDES = homeSlides();
  // Said only while it is true: installation where a product offers it, OE parts where there are any.
  const fitted = CATALOG.some((i) => i.installation && i.buyable);
  const oe = DEPARTMENTS.filter((d) => [...CATALOG, ...SELLER_ITEMS].some((i) => i.oe && i.category === d.slug));

  const collections = COLLECTIONS.map((c) => ({ c, count: countWhere(snap, c.match) })).filter((x) => x.count > 0);
  // Full rows only: 3 across when the count divides by 3 but not 4 (6 collections → 2 rows), else 4.
  const threeUp = collections.length % 3 === 0 && collections.length % 4 !== 0;

  const models = LANDING_MODELS.slice(0, 12);

  return (
    <>
      <h1 className="sr-only">Riderzpro: car and bike accessories that fit your vehicle</h1>

      {firstOrder && <FirstOrderBanner offer={couponOffer(firstOrder)} code={firstOrder.code} />}

      {/* 1 — HERO CAROUSEL ------------------------------------------------ */}
      <HeroCarousel labels={SLIDES.map((s) => s.eyebrow)}>
        {SLIDES.map((s, i) => (
          <div key={s.eyebrow} className={`relative flex flex-col justify-end overflow-hidden bg-void ${firstOrder ? "min-h-[calc(80svh-100px)] md:min-h-[calc(88svh-112px)]" : "min-h-[80svh] md:min-h-[88svh]"}`}>
            <Photo media={s.image} sizes="100vw" priority={i === 0} className="opacity-90" />
            <div className="absolute inset-0 scrim" />
            <div className="shell relative pb-24 pt-28 md:pb-32">
              <p className="eyebrow mb-3 text-accent">{s.eyebrow}</p>
              <h2 className="display-1 max-w-3xl text-balance !text-[clamp(2.25rem,9vw,5rem)] !leading-[0.95]">{s.title}</h2>
              <p className="mt-4 max-w-md text-base text-ash md:text-lg">{s.copy}</p>
              <Link href={s.href} className="btn btn-accent mt-7">
                {s.cta}
                <Icon name="arrow" size={16} />
              </Link>
            </div>
          </div>
        ))}
      </HeroCarousel>

      {/* 2 — TRUST STRIP --------------------------------------------------- */}
      <section className="bg-carbon py-6 md:py-8" aria-label="Why shop with us">
        <div className="shell">
          <ul className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            {[
              DISPATCH_PROMISE,
              "Fitment-checked for your car",
              freeDeliveryLine(delivery),
              "We deliver across India",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2 text-xs text-ash">
                <Icon name="check" size={14} className="mt-0.5 shrink-0 text-accent" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <ReviewAsk className="shell pt-8" />

      {covers.length > 0 && (
        <section className="covers-show section relative overflow-hidden bg-void" aria-label="Car and bike covers">
          <span aria-hidden className="covers-glow" />
          <div className="shell relative">
            <SectionHead eyebrow="Riderzpro covers" title="Car & bike covers" blurb="Made for your model. Pick a colour, then your car or bike." href={departmentHref("covers-guards")} hrefLabel="All covers" />
            <ul className="rail -mx-4 px-4 py-3 md:mx-0 md:px-1">
              {covers.map((item, n) => (
                <li key={item.id} style={{ "--n": n } as CSSProperties} className="cover-card w-[62%] sm:w-[36%] md:w-[28%] lg:w-[22%]">
                  <CatalogCard item={item} sizes="(min-width:1024px) 22vw, (min-width:768px) 28vw, 62vw" />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* 3 — SHOP BY DEPARTMENT ------------------------------------------- */}
      {onSale.length > 0 && (
        <section className="section bg-carbon">
          <div className="shell">
            <SectionHead eyebrow="In stock now" title="Ready to order" href="/shop" hrefLabel="View all" />
            <ul className="rail -mx-4 px-4 pb-2 md:mx-0 md:px-0">
              {onSale.map((item) => (
                <li key={item.id} className="w-[62%] sm:w-[36%] md:w-[28%] lg:w-[22%]">
                  <CatalogCard item={item} sizes="(min-width:1024px) 22vw, (min-width:768px) 28vw, 62vw" />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="section bg-void">
        <div className="shell">
          <SectionHead eyebrow="Shop" title="Shop by department" href="/shop" hrefLabel="View all" />
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            {DEPARTMENTS.map((d, i) => {
              const from = lowest.get(d.slug);
              return (
                <li key={d.slug}>
                  <Reveal delay={(i % 4) * 55} className="h-full">
                    <Link
                      data-theme="dark"
                      href={departmentHref(d.slug)}
                      className="card card-hover relative block aspect-[4/5] overflow-hidden bg-graphite"
                    >
                      <Photo media={d.image} sizes="(min-width:1024px) 22vw, (min-width:768px) 24vw, 46vw" className="zoom opacity-85" />
                      <div className="absolute inset-0 scrim-soft" />
                      <div className="absolute inset-x-0 bottom-0 p-3.5 md:p-4">
                        <p className="font-display text-lg font-extrabold leading-tight md:text-xl">{d.name}</p>
                        {from !== undefined && <p className="mt-1 text-xs text-ash">Starting at {rupees(from)}</p>}
                      </div>
                    </Link>
                  </Reveal>
                </li>
              );
            })}
          </ul>
          <SectionFootLink href="/shop" label="View all" />
        </div>
      </section>

      {looks.length > 0 && (
        <section className="section bg-void" aria-label="Riderzpro covers up close">
          <div className="shell">
            <CoverSpotlight looks={looks} />
          </div>
        </section>
      )}

      {/* 4 — SHOP BY CAR --------------------------------------------------- */}
      <section className="section bg-carbon">
        <div className="shell">
          <SectionHead
            eyebrow="Fitment"
            title="Shop by car"
            blurb="Tell us what you drive and we will show what fits it."
          />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
            <div className="card p-5 md:p-6">
              <FitmentPicker bare />
            </div>
            <div>
              <p className="eyebrow mb-3">Popular models</p>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {models.map((m) => (
                  <li key={`${m.brandSlug}/${m.slug}`}>
                    <Link
                      href={`/accessories/${m.slug}`}
                      className="card card-hover flex min-h-[44px] flex-col justify-center px-3.5 py-3"
                    >
                      <span className="text-[10px] uppercase tracking-[0.14em] text-dim">{m.brand}</span>
                      <span className="text-sm font-semibold">{m.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 5 — SHOP BY NEED -------------------------------------------------- */}
      <section className="section bg-void">
        <div className="shell">
          <SectionHead eyebrow="Popular" title="Shop by need" href="/shop" hrefLabel="All products" />
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {needs.map(({ d, g, n }) => (
              <li key={`${d.slug}/${g.slug}`}>
                <Link href={groupPageHref(d.slug, g.slug)} className="card card-hover flex h-full min-h-[88px] flex-col justify-between p-4">
                  <span className="text-[10px] uppercase tracking-[0.14em] text-dim">{d.name}</span>
                  <span className="mt-2 block font-display text-base font-bold leading-snug">{g.name}</span>
                  <span className="mt-2 text-xs text-accent tnum">{products(n)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 6 — BESTSELLERS --------------------------------------------------- */}
      {bestsellers.length > 0 && (
        <section className="section bg-carbon">
          <div className="shell">
            <SectionHead eyebrow="Customer favourites" title="Bestsellers" href="/shop?sort=popular" />
            <ul className="rail -mx-4 px-4 pb-2 md:mx-0 md:px-0">
              {bestsellers.map((item) => (
                <li key={item.id} className="w-[62%] sm:w-[36%] md:w-[28%] lg:w-[22%]">
                  <CatalogCard item={item} sizes="(min-width:1024px) 22vw, (min-width:768px) 28vw, 62vw" />
                </li>
              ))}
            </ul>
            <SectionFootLink href="/shop?sort=popular" label="View all" />
          </div>
        </section>
      )}

      {fromSellers.length > 0 && (
        <section className="section bg-void">
          <div className="shell">
            <SectionHead eyebrow="Marketplace" title="From our sellers" href="/shop" />
            <ul className="rail -mx-4 px-4 pb-2 md:mx-0 md:px-0">
              {fromSellers.map((item) => (
                <li key={item.id} className="w-[62%] sm:w-[36%] md:w-[28%] lg:w-[22%]">
                  <CatalogCard item={item} sizes="(min-width:1024px) 22vw, (min-width:768px) 28vw, 62vw" />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* 7 — COLLECTIONS --------------------------------------------------- */}
      <section className="section bg-void">
        <div className="shell">
          <SectionHead eyebrow="Collections" title="Shop by price and offer" href="/collections" />
          <ul className={`grid gap-3 sm:grid-cols-2 md:gap-4 ${threeUp ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
            {collections.map(({ c, count }, i) => (
              <li key={c.slug}>
                <Reveal delay={i * 55} className="h-full">
                  <Link
                    data-theme="dark"
                    href={`/collections/${c.slug}`}
                    className={`card card-hover relative flex aspect-[16/10] flex-col justify-end overflow-hidden bg-graphite ${threeUp ? "lg:aspect-[4/3]" : "lg:aspect-[4/5]"}`}
                  >
                    <Photo media={c.image} sizes="(min-width:1024px) 24vw, (min-width:640px) 48vw, 92vw" className="zoom opacity-75" />
                    <div className="absolute inset-0 scrim-soft" />
                    <div className="relative p-4">
                      <p className="font-display text-xl font-extrabold leading-tight">{c.name}</p>
                      <p className="mt-1 text-xs text-ash">{c.tagline}</p>
                      <p className="mt-2 text-xs text-accent tnum">{products(count)}</p>
                    </div>
                  </Link>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 8 — ORIGINAL EQUIPMENT ------------------------------------------- */}
      {oe.length > 0 && (
      <section className="section border-y border-tint/10 bg-graphite">
        <div className="shell grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-14">
          <div>
            <p className="eyebrow mb-3 text-accent">Original Equipment</p>
            <h2 className="display-3">OE parts</h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-ash md:text-base">
              Original Equipment (OE) parts are made to the car maker&apos;s own specification, for a factory fit and finish.
            </p>
          </div>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {oe.map((d) => (
              <li key={d.slug}>
                <Link
                  href={oeHref(d.slug)}
                  className="chip flex min-h-[44px] w-full items-center justify-between gap-2 hover:border-accent hover:text-accent"
                >
                  <span className="truncate">{DEPARTMENT_BY_SLUG[d.slug].short} OE</span>
                  <Icon name="chevron" size={11} className="shrink-0 text-accent" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
      )}

      {/* 9 — BRANDS -------------------------------------------------------- */}
      <section className="section bg-void">
        <div className="shell">
          <SectionHead eyebrow="Brands" title="Shop by brand" />
          <BrandStrip />
        </div>
      </section>

      {/* 10 — INSTALLATION, while a product offers it ---------------------- */}
      {fitted && (
      <section className="section bg-carbon">
        <div className="shell grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
          <div className="card relative aspect-[16/10] overflow-hidden bg-graphite">
            <Photo media="engineBay" sizes="(min-width:1024px) 46vw, 92vw" />
          </div>
          <div>
            <p className="eyebrow mb-3">Installation</p>
            <h2 className="display-2">Fitted for you, where it is offered</h2>
            <ul className="mt-5 space-y-3 text-sm text-ash md:text-base">
              {[
                "Look for the wrench on a product: you can add installation to it, at the price shown there.",
                "We call you to agree the place and the time.",
              ].map((t) => (
                <li key={t} className="flex gap-3">
                  <Icon name="check" size={16} className="mt-1 shrink-0 text-accent" />
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/garage" className="btn btn-primary">
                {STUDIO_SERVICES_LIVE ? "Ask about installation" : "How installation works"}
                <Icon name="arrow" size={16} />
              </Link>
              {SERVICES.map((s) => (
                <Link
                  key={s.href}
                  href={s.href}
                  className="inline-flex min-h-[44px] items-center text-sm text-ash underline underline-offset-4 hover:text-accent"
                >
                  {s.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>
      )}

      {/* GUIDES, as text --------------------------------------------------- */}
      <section className="section bg-void">
        <div className="shell grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
          <div>
            <h2 className="display-2">Know before you buy</h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-ash md:text-base">Short guides on covers, mats, seat covers and car audio.</p>
            <Link href="/blog" className="mt-3 inline-flex min-h-11 items-center font-semibold underline decoration-accent decoration-2 underline-offset-4">All guides</Link>
          </div>
          <GuideLinks slugs={["how-to-choose-car-cover-india", "bike-cover-size-guide", "3d-5d-7d-9d-car-mats-difference", "car-seat-cover-materials"]} title="Popular questions" />
        </div>
      </section>

      {/* 11 — WHY RIDERZPRO ------------------------------------------------ */}
      <section className="section bg-void">
        <div className="shell">
          <SectionHead eyebrow="Riderzpro" title="Why shop with us" />
          <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-14">
            <ul className="grid gap-4 sm:grid-cols-2">
              {WHY.map((w) => (
                <li key={w.title} className="card p-5">
                  <h3 className="font-display text-base font-bold">{w.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ash">{w.body}</p>
                </li>
              ))}
            </ul>
            {STATS.length > 0 && <dl className="grid grid-cols-2 content-start gap-x-4 gap-y-6">
              {STATS.map((s) => (
                <div key={s.label} className="border-t border-tint/15 pt-3">
                  <dd className="font-display text-3xl font-extrabold tnum">{s.value}</dd>
                  <dt className="mt-1 text-xs text-dim">{s.label}</dt>
                </div>
              ))}
            </dl>}
          </div>
        </div>
      </section>

      {/* 12 — REVIEWS (approved customer reviews only; hidden until there are some) ---- */}
      {REVIEWS.length > 0 && (
      <section className="section bg-carbon">
        <div className="shell">
          <SectionHead eyebrow="Reviews" title="What customers say" />
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {REVIEWS.map((r) => (
              <li key={r.id}>
                <ReviewCard review={r} />
              </li>
            ))}
          </ul>
        </div>
      </section>
      )}

      {/* 14 — ASK AI ------------------------------------------------------- */}
      <section data-theme="dark" className="relative overflow-hidden bg-void py-16 md:py-24">
        <Photo media="garageSpotlit" sizes="100vw" className="opacity-60" />
        <div className="absolute inset-0 scrim" />
        <div className="shell relative text-center">
          <h2 className="display-2 mx-auto max-w-2xl text-balance">Not sure what fits your car?</h2>
          <p className="mx-auto mt-4 max-w-md text-base text-ash">
            Tell our AI assistant your car and what you are looking for. It shows parts that fit, within your budget.
          </p>
          <Link href="/assistant" className="btn btn-accent mt-7">
            <Icon name="spark" size={18} />
            Ask our AI assistant
          </Link>
        </div>
      </section>
    </>
  );
}
