/**
 * BRAND REGISTRY
 *
 * The single place a brand is declared. Each brand keeps whatever standalone
 * store it already has — /recoil and /autoform are untouched — and gains a
 * shop-side identity so the same products can also be reached by brand from
 * /brands, from the shop filters, and from search.
 *
 * Adding a brand is one entry here plus one adapter in `./adapters`. Nothing
 * else in the app needs to know a new brand exists.
 */

import type { MediaKey } from "@/lib/media";
import type { CategorySlug } from "@/lib/data/products";

export type BrandSlug = "riderzpro" | "recoil" | "autoform" | "blaupunkt" | "qubo" | "accufit" | "motherson";

/**
 * How we're allowed to describe our relationship with the brand. These are
 * claims about the business, so each one has to match what the brand's own
 * pages already say — "Selected range" is the safe default for a brand
 * whose terms haven't been stated anywhere on the site yet.
 */
export type BrandPosition = "House brand" | "Authorised reseller" | "Selected range";

export type BrandCatalogueState =
  /** Products are live in the unified catalogue. */
  | "live"
  /** Registered and stocked, but the catalogue import has not landed yet. */
  | "importing";

export type Brand = {
  slug: BrandSlug;
  /** Set in the brand's own casing — never re-cased for display. */
  name: string;
  position: BrandPosition;
  tagline: string;
  blurb: string;
  /** The standalone brand store, where one exists. Kept as a first-class destination. */
  storeHref: string | null;
  storeLabel: string | null;
  image: MediaKey;
  /** Shop categories this brand sells into. Used for the brand cards and SEO copy. */
  categories: CategorySlug[];
  state: BrandCatalogueState;
  /** Shown on the brand page as the sourcing statement. Must stay factual. */
  provenance: string;
};

export const BRANDS: Brand[] = [
  {
    slug: "riderzpro",
    name: "Riderzpro",
    position: "House brand",
    tagline: "Our own range.",
    blurb:
      "Mats, covers, lighting, off-road hardware and performance parts under our own name.",
    storeHref: null,
    storeLabel: null,
    image: "heroWorkshopNight",
    categories: ["interior", "exterior", "multimedia", "covers-guards", "utilities", "off-roading", "lighting", "accessories"],
    state: "live",
    provenance: "Sold by Riderzpro. Each product page shows its warranty.",
  },
  {
    slug: "accufit",
    name: "Accufit",
    // The owner, 31 December 2026: Riderzpro is a partner and retailer of Accufit.
    position: "Authorised reseller",
    tagline: "Floor mats, mud flaps and boot mats made for your car.",
    blurb:
      "All season TPE floor mats, XCM extra coverage mats, boot mats and OE type mud flaps by Accufit, each made for one car model: Maruti Suzuki, Hyundai, Tata, Mahindra, Toyota, Kia, Honda and more.",
    storeHref: null,
    storeLabel: null,
    image: "washBay",
    categories: ["interior", "exterior", "covers-guards"],
    state: "live",
    provenance: "Sold by Riderzpro, a retailer of Accufit. Part numbers, cars and MRP are from Accufit's own price list.",
  },
  {
    slug: "motherson",
    name: "Motherson",
    // The owner, 31 December 2026: Riderzpro is an authorised Motherson seller.
    position: "Authorised reseller",
    tagline: "Door visors, roof rails, LED bulbs, wipers and more.",
    blurb:
      "Chrome line door visors and roof rails by car model, LED headlight bulbs and wiper blades by size, fog lamps, bike mirrors, door edge guards, dash cams, coolant and car fragrances by Motherson.",
    storeHref: null,
    storeLabel: null,
    image: "cityNightRain",
    categories: ["exterior", "lighting", "covers-guards", "utilities", "multimedia", "accessories"],
    state: "live",
    provenance: "Sold by Riderzpro, an authorised Motherson seller. Part numbers and MRP follow Motherson's official website.",
  },
  {
    slug: "recoil",
    name: "RECOIL",
    position: "Authorised reseller",
    tagline: "Amplifiers, DSP, drivers and everything between.",
    blurb:
      "The full RECOIL car-audio and installation range — amplifiers, processors, component and coaxial speakers, subwoofers, damping, wiring and distribution.",
    storeHref: "/recoil",
    storeLabel: "RECOIL catalogue",
    image: "studioMonitors",
    categories: ["multimedia"],
    state: "live",
    provenance:
      "Imported from the official RECOIL price list and matched model number by model number to the manufacturer's own catalogue.",
  },
  {
    slug: "autoform",
    name: "Autoform",
    // Matches the wording already on /autoform: "Authorised Riderzpro reseller".
    position: "Authorised reseller",
    tagline: "Seat covers cut to your car.",
    blurb:
      "Autoform's Eco and Signature seat cover designs, 7D and universal floor mats, cushions and car care.",
    storeHref: "/autoform",
    storeLabel: "Autoform brand store",
    image: "cockpitScreen",
    categories: ["interior"],
    state: "live",
    provenance:
      "Names, MRPs and photos follow Autoform's official website.",
  },
  {
    slug: "blaupunkt",
    name: "Blaupunkt",
    // The catalogue is imported and live, but the reseller relationship has
    // never been stated on the site, so use a neutral label. Switch to
    // "Authorised reseller" once the owner confirms it.
    position: "Selected range",
    tagline: "German car audio, head units and dash cams.",
    blurb:
      "Head units, amplifiers, speakers, subwoofers, rear-seat entertainment, dash cams and installation accessories.",
    storeHref: null,
    storeLabel: null,
    image: "studioMonitors",
    categories: ["multimedia"],
    state: "live",
    provenance:
      "Imported from the Blaupunkt Brochure 2026 supplied by the distributor. MRP and specifications are reproduced as printed; a model is only listed where the catalogue gives it a photograph of its own.",
  },
  {
    slug: "qubo",
    name: "Qubo",
    position: "Selected range",
    tagline: "Dash cams, front and rear.",
    blurb: "Qubo dash cams from 2K to 4K: front only or front and rear, with GPS or 4G on some models.",
    storeHref: null,
    storeLabel: null,
    image: "cockpitScreen",
    categories: ["multimedia"],
    state: "live",
    provenance: "Sold by Riderzpro. Specifications are as the maker gives them.",
  },
];

/**
 * BLAUPUNKT — imported from the supplied brochure, 11 August 2026.
 *
 * Do not attempt to crawl blaupunktcar.in. It sits entirely behind a Cloudflare
 * bot challenge; every path returns 403 to an identifying client, including the
 * sitemap.xml its own robots.txt declares. Getting past that means presenting as
 * a browser, which is circumventing bot detection rather than honouring
 * robots.txt. It is also unnecessary — the brochure is the better source, and
 * `npm run import:blaupunkt` reads it.
 */

export const BRAND_BY_SLUG: Record<BrandSlug, Brand> = Object.fromEntries(
  BRANDS.map((b) => [b.slug, b]),
) as Record<BrandSlug, Brand>;

export function getBrand(slug: string): Brand | undefined {
  return BRANDS.find((b) => b.slug === slug);
}

/** Brands whose products are actually in the catalogue right now. */
export const LIVE_BRANDS = BRANDS.filter((b) => b.state === "live");

/** Brands that have a store page of their own, for the "brand stores" rail. */
export const BRAND_STORES = BRANDS.filter((b) => b.storeHref !== null);
