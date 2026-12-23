import type { ShopItem } from "@/lib/catalog/types";
import type { MediaKey } from "@/lib/media";
import { departmentHref, groupHref, type DepartmentSlug } from "./taxonomy";

/** The big slides at the top of the website's home page and the buyer app's home screen (homeSlides). */

type Slide = { eyebrow: string; title: string; copy: string; cta: string; department: DepartmentSlug; group?: string; image: MediaKey };

const SLIDES: Slide[] = [
  // Covers lead: they are what sellers may always sell (src/lib/catalog/on-sale.ts).
  {
    eyebrow: "Car Covers",
    title: "A cover made for your car",
    copy: "All-weather body covers for your car model, delivered across India.",
    cta: "Shop covers",
    department: "covers-guards",
    group: "exterior",
    image: "cityNightRain",
  },
  {
    eyebrow: "Interior",
    title: "Seat covers, cut to your car",
    copy: "Seat covers, mats and comfort pieces, listed by car model.",
    cta: "Shop seat covers",
    department: "interior",
    group: "seat-covers",
    image: "cockpitScreen",
  },
  {
    eyebrow: "Multimedia",
    title: "Sound that fills the cabin",
    copy: "Speakers, subwoofers, amplifiers and head units.",
    cta: "Shop multimedia",
    department: "multimedia",
    image: "studioMonitors",
  },
  {
    eyebrow: "Lighting Solutions",
    title: "See further. Be seen.",
    copy: "Projectors, LED bulbs, DRLs and fog lamps.",
    cta: "Shop lighting",
    department: "lighting",
    image: "tailLightBokeh",
  },
  {
    eyebrow: "Off-Roading",
    title: "Gear for the unpaved",
    copy: "Recovery, armour and expedition hardware for the trail.",
    cta: "Shop off-roading",
    department: "off-roading",
    image: "defenderSaltFlat",
  },
];

const BIKE_COVER = /\b(bike|scooter|motorcycle|two[\s-]?wheeler)s?\b.*\bcovers?\b/i;

/** The slides, true to what is in the shop: bike covers are named only while one can be bought. */
export function homeSlides(items: Pick<ShopItem, "title" | "sub" | "buyable">[]) {
  const bikes = items.some((i) => i.buyable && BIKE_COVER.test(`${i.title} ${i.sub}`));
  return SLIDES.map((s, n) => ({
    ...s,
    ...(n === 0 && bikes ? { eyebrow: "Car & Bike Covers", copy: "All-weather body covers for your car model, and bike covers, delivered across India." } : {}),
    href: s.group ? groupHref(s.department, s.group) : departmentHref(s.department),
  }));
}
