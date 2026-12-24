/**
 * The buyer app's home screen, as the owner arranges it on Admin → App home: which sections show, in
 * what order, and a notice for the top. Client-safe; stored in site_settings (site-settings.ts).
 * The phone gets a change within a minute, without a new app version.
 */

export const APP_HOME_SECTIONS = [
  { id: "banners", name: "Banners", text: "The same slides as the website's home page." },
  { id: "covers", name: "Car & bike covers", text: "Every body cover on sale, one card per colour. Shows while there are any." },
  { id: "categories", name: "Categories", text: "Every department that has products." },
  { id: "fits", name: "Fits your car", text: "Products for the shopper's saved car, ready to order first. Shows once a car is chosen." },
  { id: "ready", name: "Ready to order", text: "What can be bought today." },
  { id: "offers", name: "Offers", text: "Public coupons that are running." },
  { id: "sellers", name: "From our sellers", text: "The newest products from approved sellers." },
] as const;

export type AppHomeSectionId = (typeof APP_HOME_SECTIONS)[number]["id"];
export type AppHomeSettings = { sections: { id: AppHomeSectionId; on: boolean }[]; notice: string | null };

export const NOTICE_MAX = 160;

/** Reads the stored value: unknown sections are dropped, and ones added since it was saved come last, switched on. */
export function readAppHome(value: unknown): AppHomeSettings {
  const v = (value ?? {}) as { sections?: unknown; notice?: unknown };
  const known = new Set<string>(APP_HOME_SECTIONS.map((s) => s.id));
  const sections: AppHomeSettings["sections"] = [];
  for (const s of Array.isArray(v.sections) ? (v.sections as { id?: unknown; on?: unknown }[]) : []) {
    if (typeof s?.id === "string" && known.delete(s.id)) sections.push({ id: s.id as AppHomeSectionId, on: s.on !== false });
  }
  for (const s of APP_HOME_SECTIONS) if (known.has(s.id)) sections.push({ id: s.id, on: true });
  const notice = typeof v.notice === "string" ? v.notice.trim().slice(0, NOTICE_MAX) : "";
  return { sections, notice: notice || null };
}
