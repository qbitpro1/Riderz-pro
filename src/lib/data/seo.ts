import { STUDIO_SERVICES_LIVE, studioHidden, withoutHiddenStudio } from "./studio";
import type { Metadata } from "next";
import type { MediaKey } from "@/lib/media";
import { SITE } from "@/lib/data/site";
import { type DeliveryRule } from "@/lib/store/shipping";

/* ------------------------------------------------------- shared SEO helpers */
/* Pure functions, no catalogue import: safe in any server file. */

/** Absolute URL for a site path. */
export const absUrl = (path: string): string => `${SITE.url}${path}`;

/** JSON for a `<script type="application/ld+json">`; `<` is escaped so data can never close the tag. */
export const ldJson = (data: unknown): string => JSON.stringify(data).replace(/</g, "\\u003c");

export const ORGANIZATION_ID = `${SITE.url}/#organization`;

/** The shop, once on every page. Returns and delivery are the shop's own rules (/support/returns, /support/shipping). */
export function organizationLd(delivery: DeliveryRule) {
  const india = { "@type": "DefinedRegion", addressCountry: "IN" };
  const inr = (v: object) => ({ "@type": "MonetaryAmount", currency: "INR", ...v });
  return {
    "@context": "https://schema.org",
    // An online store: there is no walk-in address to publish yet.
    "@type": "OnlineStore",
    "@id": ORGANIZATION_ID,
    legalName: SITE.legalName,
    logo: absUrl("/brand/riderzpro-logo.png"),
    image: absUrl("/opengraph-image"),
    name: SITE.name,
    description: SITE.description,
    url: SITE.url,
    telephone: SITE.phone,
    email: SITE.email,
    address: { "@type": "PostalAddress", addressCountry: "IN" },
    hasMerchantReturnPolicy: {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "IN",
      returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: 1, // asked for on the day of delivery
      returnMethod: "https://schema.org/ReturnByMail",
      returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
      itemDefectReturnFees: "https://schema.org/FreeReturn",
      merchantReturnLink: absUrl("/support/returns"),
    },
    hasShippingService: {
      "@type": "ShippingService",
      name: "Standard delivery in India",
      fulfillmentType: "https://schema.org/FulfillmentTypeDelivery",
      shippingConditions: [
        { "@type": "ShippingConditions", shippingDestination: india, ...(delivery.freeOver > 0 ? { orderValue: inr({ minValue: delivery.freeOver }) } : {}), shippingRate: inr({ value: 0 }) },
        ...(delivery.freeOver > 0 ? [{ "@type": "ShippingConditions", shippingDestination: india, orderValue: inr({ maxValue: delivery.freeOver - 1 }), shippingRate: inr({ value: delivery.fee }) }] : []),
      ],
    },
  };
}

export type LdLink = { name: string; path: string };

export function breadcrumbLd(trail: LdLink[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((t, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: t.name,
      item: absUrl(t.path),
    })),
  };
}

export function itemListLd(name: string, items: LdLink[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((t, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: t.name,
      url: absUrl(t.path),
    })),
  };
}

/** What a search result shows of a title before it cuts it off. */
const TITLE_MAX = 65;

/**
 * A page's <title>. The root layout adds " | Riderzpro"; a title that would get too long with it goes
 * without, and one that is too long by itself ends at a word. `code` (a model number) is always kept.
 */
export function pageTitle(title: string, code?: string | null): NonNullable<Metadata["title"]> {
  const end = code && !title.includes(code) ? ` (${code})` : "";
  const full = title + end;
  if (!/riderzpro/i.test(full) && `${full} | ${SITE.name}`.length <= TITLE_MAX) return full;
  if (full.length <= TITLE_MAX) return { absolute: full };
  const cut = title.slice(0, TITLE_MAX - end.length + 1);
  return { absolute: cut.slice(0, Math.max(cut.lastIndexOf(" "), 20)).replace(/[\s,;:|&–—(+-]+$/, "") + end };
}

/** A long text cut at a word, for a description in search results. */
export function clip(text: string, max = 160): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : `${t.slice(0, t.lastIndexOf(" ", max - 1)).replace(/[\s,;:.–—-]+$/, "")}…`;
}

/** Site default share image (file-convention routes in `src/app`). */
const DEFAULT_OG = { url: "/opengraph-image", width: 1200, height: 630, alt: "Riderzpro: Car & Bike Accessories" };
const DEFAULT_TWITTER = "/twitter-image";

/**
 * Page metadata with a canonical that ignores the query string (filtered views
 * such as `?group=…&oe=1&sort=…` all point at the clean page), plus complete
 * Open Graph and Twitter fields. A page's own `openGraph` replaces the layout's
 * wholesale, so siteName / locale / type are repeated here.
 *
 * `title` becomes the page's <title> through `pageTitle`; share cards get it in full. Optional:
 * `image` (absolute or root-relative URL, falls back to the site image),
 * `ogTitle` / `ogDescription` (share-card wording that differs from the page's),
 * `type` (Open Graph type, default "website"), `robots`.
 */
export function pageMeta(opts: {
  title: string;
  description: string;
  path: string;
  image?: string;
  imageAlt?: string;
  ogTitle?: string;
  ogDescription?: string;
  type?: "website" | "article";
  robots?: Metadata["robots"];
}): Metadata {
  const named = /riderzpro/i.test(opts.title);
  const shareTitle = opts.ogTitle ?? (named ? opts.title : `${opts.title} | ${SITE.name}`);
  const shareDescription = opts.ogDescription ?? opts.description;
  const image = opts.image ? { url: opts.image, alt: opts.imageAlt ?? shareTitle } : DEFAULT_OG;
  return {
    title: pageTitle(opts.title),
    description: opts.description,
    alternates: { canonical: opts.path },
    ...(opts.robots ? { robots: opts.robots } : {}),
    openGraph: {
      type: opts.type ?? "website",
      locale: "en_IN",
      siteName: SITE.name,
      title: shareTitle,
      description: shareDescription,
      url: opts.path,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description: shareDescription,
      images: [opts.image ?? DEFAULT_TWITTER],
    },
  };
}


export type SeoLanding = {
  slug: string;
  eyebrow: string;
  h1: string;
  title: string;
  description: string;
  intro: string;
  media: MediaKey;
  /** Primary destination the page funnels into. */
  cta: { href: string; label: string };
  secondary?: { href: string; label: string };
  sections: { heading: string; body: string }[];
  links: { label: string; href: string }[];
  /** Render the store block: departments, collections and brands. */
  store?: boolean;
};

const INSTALLATION = STUDIO_SERVICES_LIVE ? "Ask about installation" : "How installation works";

const ALL_SEO_LANDINGS: SeoLanding[] = [
  {
    slug: "car-modification",
    eyebrow: "Car modification",
    h1: "CAR MODIFICATION, DONE PROPERLY.",
    title: "Car Modification Near Me — Body Kits, Audio & Off-Road",
    description:
      "Car modification with Riderzpro: body kits, facelifts, custom interiors, car audio, PPF, off-road builds and performance tuning.",
    intro:
      "Modification goes wrong for three reasons: parts that do not fit, work that cannot be undone, and nobody taking responsibility afterwards. We fix all three by checking fitment first, keeping work reversible and documenting all of it.",
    media: "garageSpotlit",
    cta: { href: "/build", label: "Configure your build" },
    secondary: { href: "/garage", label: INSTALLATION },
    sections: [
      {
        heading: "A costed build sheet, not a vague quote",
        body: "Use the configurator to pick exterior, wheels, interior, audio and performance items and watch a live estimate build up — parts and labour included, filtered to your platform.",
      },
      {
        heading: "One team, one point of contact",
        body: "Exterior, interior, audio, PPF, off-road and performance work planned by one team. Your car does not tour four markets and come back with four opinions.",
      },
      {
        heading: "Reversible where it matters",
        body: "Original bumpers, suspension and ECU maps are archived and returned. A car that can be put back to standard is worth considerably more when you sell it.",
      },
      {
        heading: "Within the law",
        body: "All work follows the Central Motor Vehicles Rules. We keep emissions hardware intact, keep exhaust noise within limits, aim headlamps on a beam setter, and put in writing anything that needs an RTO endorsement.",
      },
    ],
    links: [
      { label: "Build your car", href: "/build" },
      { label: "Body kits & facelifts", href: "/body-kits" },
      { label: "Custom interiors", href: "/interiors" },
      { label: "Performance", href: "/performance" },
      { label: "Off-road builds", href: "/off-road" },
      { label: "Riderzpro builds", href: "/builds" },
    ],
  },
  {
    slug: "car-accessories",
    eyebrow: "Car & bike accessories",
    h1: "CAR ACCESSORIES THAT ACTUALLY FIT.",
    title: "Car Accessories Online in India: Covers, Mats & Audio",
    description:
      "Buy car accessories online in India: car covers, seat covers, floor mats, speakers, stereos, lighting and off-roading gear, listed by car model with clear prices.",
    intro:
      "Pick your car once and the shop shows what fits it: seat covers cut to your seat pattern, mats cut to your floor, lighting and audio matched to your model.",
    media: "tailLightBokeh",
    cta: { href: "/shop", label: "Shop accessories" },
    secondary: { href: "/garage", label: INSTALLATION },
    store: true,
    sections: [
      {
        heading: "Eight departments, one shop",
        body: "Interior, exterior, multimedia, covers and guards, utilities, off-roading, lighting and a performance and travel section. Each department is split into the product types people actually search for.",
      },
      {
        heading: "Fitment checked before dispatch",
        body: "Tell us your make, model, variant and year and we confirm the part fits before it ships. If a part we confirmed as compatible does not fit, we collect it and refund in full.",
      },
      {
        heading: "Several brands, one cart",
        body: "The Riderzpro house range sits next to RECOIL and Blaupunkt car audio, Autoform seat covers, Qubo dash cams, Accufit floor mats and mud flaps, and Motherson door visors, roof rails and wiper blades. Filter across all of them by brand, department, price and fitment, and check out once.",
      },
      {
        heading: "Installation where it is offered",
        body: "Installation can be added to products marked with the wrench, at the price shown on the product page.",
      },
      {
        heading: "Savings only where they are real",
        body: "Products show their selling price and MRP. The Biggest savings collection only includes items where the price sits at least 10% below the MRP.",
      },
    ],
    links: [
      { label: "Bestsellers", href: "/collections/bestsellers" },
      { label: "Under \u20b9999", href: "/collections/under-999" },
      { label: "All collections", href: "/collections" },
      { label: "Shop by brand", href: "/brands" },
      { label: INSTALLATION, href: "/garage" },
      { label: "Audio builds", href: "/audio" },
    ],
  },
  {
    slug: "suv-modification",
    eyebrow: "SUV modification",
    h1: "SUV MODIFICATION & OFF-ROAD BUILDS.",
    title: "SUV Modification & Off-Road Accessories in India",
    description:
      "SUV modification for Thar, Fortuner, Scorpio N, XUV700, Gurkha, Jimny, Wrangler, Hilux and Defender. Lift kits, underbody guards, recovery, expedition gear, interiors.",
    intro:
      "An SUV can be built three ways: for the trail, for the highway, or for the second row. We do all three, and the first question we ask is which one you actually want.",
    media: "defenderSaltFlat",
    cta: { href: "/off-road", label: "Off-road builds" },
    secondary: { href: "/interiors", label: "Luxury interiors" },
    sections: [
      {
        heading: "Trail builds",
        body: "Progressive lift kits with corrected geometry, chassis-mounted sliders and skid plates, rated recovery points, winches, snorkels and all-terrain rubber.",
      },
      {
        heading: "Expedition builds",
        body: "Platform racks, hard-shell tents, drawer and fridge systems, dual battery with solar, awnings and auxiliary lighting — wired properly and fused.",
      },
      {
        heading: "Lounge builds",
        body: "Captain seats, electric recliners, automatic footrests, alcantara headliners, rear entertainment and full acoustic treatment for the second row.",
      },
      {
        heading: "Street builds",
        body: "Chrome delete, body kits, forged wheels, lowered or levelled stance, projector lighting and a DSP audio system that suits a big cabin.",
      },
    ],
    links: [
      { label: "Thar accessories", href: "/accessories/thar" },
      { label: "Fortuner accessories", href: "/accessories/fortuner" },
      { label: "Scorpio N accessories", href: "/accessories/scorpio-n" },
      { label: "XUV700 accessories", href: "/accessories/xuv700" },
      { label: "Gurkha accessories", href: "/accessories/gurkha" },
      { label: "Jimny accessories", href: "/accessories/jimny" },
    ],
  },
];

/** The landings without what is off with the workshop pages (src/lib/data/studio.ts): two landings, and links in the third. */
export const SEO_LANDINGS: SeoLanding[] = ALL_SEO_LANDINGS.filter((l) => !studioHidden(`/${l.slug}`)).map((l) => ({
  ...l,
  links: withoutHiddenStudio(l.links),
  secondary: l.secondary && studioHidden(l.secondary.href) ? undefined : l.secondary,
}));

export function findLanding(slug: string): SeoLanding | undefined {
  return SEO_LANDINGS.find((l) => l.slug === slug);
}
