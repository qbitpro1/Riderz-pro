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
