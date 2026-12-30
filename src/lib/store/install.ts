import { isCarCover } from "@/lib/catalog/on-sale";
import type { ProductDetail } from "./types";

/**
 * How a product gets onto the car, as its seller set it:
 *   offered  the shopper picks: fit it themselves, or have it installed for the price shown
 *   self     the shopper fits it
 *   none     nothing to fit, such as a body cover
 */
export const INSTALL_MODES = ["offered", "self", "none"] as const;
export type InstallMode = (typeof INSTALL_MODES)[number];

/**
 * Installation is offered once it has a price (0: included). The makers' price lists only say that their products
 * can be installed, and Riderzpro doesn't promise that: without a price the shopper fits it.
 */
export const offeredInstallation = (d: Pick<ProductDetail, "installation">): ProductDetail["installation"] =>
  typeof d.installation?.price === "number" ? d.installation : null;

/** The seller's choice; for a product nobody has set yet, what its own record says. */
export function installMode(d: Pick<ProductDetail, "installMode" | "installation" | "department" | "group" | "title">): InstallMode {
  return d.installMode ?? (offeredInstallation(d) ? "offered" : isCarCover(d) ? "none" : "self");
}

/**
 * Where Riderzpro fits products today: the owner's list (30 Dec 2026). `cities: null` is the whole state. The
 * order is checked against it (orders.ts); the products themselves go anywhere in India. New place: add it here.
 */
export const INSTALL_AREAS: readonly { state: string; cities: readonly string[] | null }[] = [
  { state: "Delhi", cities: null },
  { state: "Haryana", cities: ["Gurugram", "Faridabad", "Panipat"] },
  { state: "Uttar Pradesh", cities: ["Noida", "Greater Noida", "Ghaziabad"] },
  { state: "Rajasthan", cities: ["Jaipur"] },
  { state: "Uttarakhand", cities: ["Dehradun"] },
];

/** Other names these cities go by in an address: as typed, or as the map gives them. */
const ALSO: Record<string, string[]> = {
  Gurugram: ["gurgaon"],
  Noida: ["gautambuddhanagar", "gautambudhnagar", "gautambuddhnagar"],
  Ghaziabad: ["gaziabad"],
};
const plain = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

/** Is installation done at this address? "Sector 62, Noida" and "Dehra Dun" count. */
export function installsIn(state: string, city: string): boolean {
  const area = INSTALL_AREAS.find((a) => a.state === state);
  if (!area) return false;
  const typed = plain(city);
  return area.cities === null || area.cities.some((c) => [plain(c), ...(ALSO[c] ?? [])].some((name) => typed.includes(name)));
}

const listed = (names: readonly string[]) => `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
const PLACES = listed(INSTALL_AREAS.flatMap((a) => a.cities ?? [a.state]));
export const ACROSS_INDIA = "We deliver products across India.";
export const INSTALL_WHERE = `Installation is available in ${PLACES}. Coming to more cities soon.`;
/** Why an order with installation can't go to this address. */
export const noInstallIn = (city: string) => `We can't install in ${city.trim() || "this city"} yet, only in ${PLACES}. You can still order the product without installation: we deliver across India.`;
