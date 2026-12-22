import type { MediaKey } from "@/lib/media";
import { departmentHref, groupHref, type DepartmentSlug } from "./taxonomy";

/** The big slides at the top of the website's home page and the buyer app's home screen. */

type Slide = { eyebrow: string; title: string; copy: string; cta: string; department: DepartmentSlug; group?: string; image: MediaKey };

const SLIDES: Slide[] = [
  // Car and bike covers are what is on sale today (src/lib/catalog/on-sale.ts), so they lead.
  {
    eyebrow: "Car & Bike Covers",
    title: "A cover made for your car",
    copy: "All-weather body covers made for your car model, and bike covers. In stock, delivered across India.",
    cta: "Shop covers",
    department: "covers-guards",
    group: "exterior",
    image: "cityNightRain",
  },
  {
    eyebrow: "Interior",
    title: "Seat covers, cut to your car",
    copy: "Covers, mats and comfort pieces made for your exact model.",
    cta: "Shop seat covers",
    department: "interior",
    group: "seat-covers",
    image: "cockpitScreen",
  },
  {
    eyebrow: "Multimedia",
    title: "Sound that fills the cabin",
    copy: "Speakers, subwoofers, amplifiers and head units, installed properly.",
    cta: "Shop multimedia",
    department: "multimedia",
    image: "speakerCone",
  },
  {
    eyebrow: "Lighting Solutions",
    title: "See further. Be seen.",
    copy: "Projectors, LED bulbs, DRLs and fog lamps, wired with relays and fuses.",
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

export const HOME_SLIDES = SLIDES.map((s) => ({ ...s, href: s.group ? groupHref(s.department, s.group) : departmentHref(s.department) }));
