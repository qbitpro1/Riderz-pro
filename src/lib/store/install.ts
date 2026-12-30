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
 * Where Riderzpro fits products today: the owner's list, each state with the cities named on the site. The order
 * is checked by state (orders.ts), as the place and the time are agreed on a call. New state: add it here.
 */
export const INSTALL_AREAS = [
  { state: "Delhi", cities: ["New Delhi", "Dwarka", "Rohini"] },
  { state: "Haryana", cities: ["Gurugram", "Faridabad", "Panipat"] },
  { state: "Uttar Pradesh", cities: ["Noida", "Ghaziabad", "Lucknow"] },
  { state: "Rajasthan", cities: ["Jaipur", "Jodhpur", "Udaipur"] },
  { state: "Uttarakhand", cities: ["Dehradun", "Haridwar", "Rishikesh"] },
] as const;

const INSTALL_STATES: string[] = INSTALL_AREAS.map((a) => a.state);
export const installsIn = (state: string): boolean => INSTALL_STATES.includes(state);

const listed = (names: readonly string[]) => `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
export const INSTALL_WHERE = `Installation is available only in ${listed(INSTALL_STATES)} right now. Coming to more cities soon.`;
/** The same with the cities, for the installation pages and Ask AI. */
export const INSTALL_WHERE_CITIES = `Installation is available right now in ${INSTALL_AREAS.map((a) => `${a.state} (${a.cities.join(", ")})`).join("; ")}. Coming to more cities soon.`;
/** Why an order with installation can't go to this state. */
export const noInstallIn = (state: string) => `We can't install in ${state} yet, only in ${listed(INSTALL_STATES)}. You can still order the product on its own.`;
