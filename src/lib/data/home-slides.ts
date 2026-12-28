import { isCarCover } from "@/lib/catalog/on-sale";
import { sortItems } from "@/lib/catalog/filters";
import type { ShopItem } from "@/lib/catalog/types";
import type { MediaKey } from "@/lib/media";
import { groupPageHref } from "./shelves";
import { departmentHref, type DepartmentSlug } from "./taxonomy";

/** The big slides at the top of the website's home page and the buyer app's home screen (homeSlides), and the covers they promote. */

type Slide = {
  eyebrow: string;
  title: string;
  copy: string;
  cta: string;
  department: DepartmentSlug;
  group?: string;
  image: MediaKey;
};

const SLIDES: Slide[] = [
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

type Cover = Pick<ShopItem, "title" | "sub" | "category" | "group" | "buyable" | "price"> & { family?: ShopItem["family"] };
const isBike = (i: Pick<ShopItem, "title" | "sub">) => /\b(bike|scooter|motorcycle|two[\s-]?wheeler)s?\b/i.test(`${i.title} ${i.sub}`);
const forSale = <T extends Cover>(items: T[]) => items.filter((i) => i.buyable && i.price !== null && isCarCover({ ...i, department: i.category }));

/** The car and bike covers a shopper can buy now, one card per colour: what the home pages promote. */
export const coversOnSale = <T extends ShopItem>(items: T[]): T[] => {
  const all = sortItems(forSale(items), "popular");
  // Covers with a car or bike picker first; then car covers and bike covers in turns, so a short row shows both.
  const own = [...all.filter((i) => i.family), ...all.filter((i) => !i.family)];
  const [cars, bikes] = [own.filter((i) => !isBike(i)), own.filter(isBike)];
  return Array.from({ length: Math.max(cars.length, bikes.length) }, (_, n) => [cars[n], bikes[n]]).flat().filter((i): i is T => i !== undefined);
};

/** The slides. Covers are not among them: the home page and the app have a row of their own for those. */
export const homeSlides = () => SLIDES.map((s) => ({ ...s, href: s.group ? groupPageHref(s.department, s.group) : departmentHref(s.department) }));
