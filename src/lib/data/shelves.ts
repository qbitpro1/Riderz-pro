import { groupHref, type DepartmentSlug } from "./taxonomy";

/**
 * SHELF PAGES: /shop/{department}/{slug}
 *
 * One product type with an address of its own ("Bike covers", "Car amplifiers"), because that is what people
 * type into Google. A filtered view (/shop/covers-guards?group=exterior) can't be found there: it points at the
 * department page. Only types with enough products to be worth a page are here; the rest stay filters.
 *
 * Client-safe and short: the menus read it. The words on each page are in shelf-texts.ts.
 */
export type Shelf = {
  department: DepartmentSlug;
  slug: string;
  name: string;
  /** The department group its products are in. */
  group: string;
  /** Only these product types of the group. Missing: the whole group, whose links then lead here. */
  subs?: string[];
};

export const SHELVES: Shelf[] = [
  { department: "covers-guards", slug: "car-covers", name: "Car Covers", group: "exterior", subs: ["Car covers", "Body covers"] },
  { department: "covers-guards", slug: "bike-covers", name: "Bike Covers", group: "exterior", subs: ["Bike covers"] },
  { department: "interior", slug: "seat-covers", name: "Seat Covers", group: "seat-covers" },
  { department: "interior", slug: "floor-mats", name: "Floor Mats", group: "floor-mats" },
  { department: "multimedia", slug: "speakers", name: "Speakers", group: "speakers" },
  { department: "multimedia", slug: "subwoofers", name: "Subwoofers", group: "subwoofers" },
  { department: "multimedia", slug: "amplifiers", name: "Amplifiers", group: "amplifiers" },
  { department: "multimedia", slug: "android-stereos", name: "Android Car Stereos", group: "displays" },
  { department: "multimedia", slug: "dash-cams", name: "Dash Cams", group: "cameras", subs: ["Dash cams"] },
];

export const shelfHref = (s: Pick<Shelf, "department" | "slug">): string => `/shop/${s.department}/${s.slug}`;

export const findShelf = (department: string, slug: string): Shelf | undefined => SHELVES.find((s) => s.department === department && s.slug === slug);

export const onShelf = (s: Shelf, i: { category: string; group: string; sub: string }): boolean =>
  i.category === s.department && i.group === s.group && (!s.subs || s.subs.includes(i.sub));

/** Where a group's link leads on the website: its own page if it has one, else the filtered department. (The app has its own links.) */
export function groupPageHref(department: DepartmentSlug, group: string): string {
  const shelf = SHELVES.find((s) => s.department === department && s.group === group && !s.subs);
  return shelf ? shelfHref(shelf) : groupHref(department, group);
}
