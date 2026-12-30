/**
 * PRODUCT REGISTRATIONS (/warranty). Client-safe; the input check is in ./schema, the rest in
 * src/lib/server/warranty.ts.
 */
export const PRODUCTS = [
  { value: "car_cover", label: "Car cover" },
  { value: "bike_cover", label: "Bike or scooter cover" },
  { value: "other", label: "Something else" },
] as const;
export type ProductKind = (typeof PRODUCTS)[number]["value"];

/** Where it was bought. The QR code on a pack can name one: /warranty?from=meesho */
export const SHOPS = [
  { value: "riderzpro", label: "riderzpro.com or the app" },
  { value: "meesho", label: "Meesho" },
  { value: "blinkit", label: "Blinkit" },
  { value: "amazon", label: "Amazon" },
  { value: "flipkart", label: "Flipkart" },
  { value: "shop", label: "A shop" },
  { value: "other", label: "Somewhere else" },
] as const;
export type Shop = (typeof SHOPS)[number]["value"];

export const productLabel = (v: string) => PRODUCTS.find((p) => p.value === v)?.label ?? v;
export const shopLabel = (v: string) => SHOPS.find((s) => s.value === v)?.label ?? v;
export const isShop = (v: unknown): v is Shop => SHOPS.some((s) => s.value === v);

/** The box for offers, and the line under the form that says who sends them and how. The form ticks it to begin with. */
export const OFFERS_LABEL = "Keep me updated about new offers";
export const OFFERS_NOTE = "Offers come from Riderzpro on WhatsApp, and you can stop them at any time.";
/** Stored with their yes: the words, and that the box came ticked, so these can be told apart from boxes people ticked themselves. */
export const OFFERS_TEXT = `${OFFERS_LABEL}. ${OFFERS_NOTE} (box ticked to begin with)`;

/** Registrations are deleted this long after the purchase: longer than any warranty below. */
export const KEEP_YEARS = 4;
/** A purchase older than this can't be registered. */
export const OLDEST_YEARS = 3;
export const MONTHS_MAX = 36;

/** What the owner promised for covers, until Admin → Product registrations says otherwise. */
export const COVER_MONTHS = 1;

/** coverMonths null: the owner emptied it, and no period is promised anywhere. */
export type WarrantySettings = { coverMonths: number | null; couponCode: string | null };

export function readWarranty(value: unknown): WarrantySettings {
  if (value === undefined || value === null) return { coverMonths: COVER_MONTHS, couponCode: null };
  const v = value as { coverMonths?: unknown; couponCode?: unknown };
  const m = v.coverMonths;
  return {
    coverMonths: typeof m === "number" && Number.isInteger(m) && m >= 1 && m <= MONTHS_MAX ? m : null,
    couponCode: typeof v.couponCode === "string" && v.couponCode ? v.couponCode : null,
  };
}

/** "6 months", "1 year", "18 months", "2 years". */
export const period = (months: number) =>
  months % 12 === 0 ? `${months / 12} ${months === 12 ? "year" : "years"}` : `${months} ${months === 1 ? "month" : "months"}`;

/** Today in India as YYYY-MM-DD, `yearsAgo` years back if asked. */
export function indiaDay(now = new Date(), yearsAgo = 0): string {
  const day = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return `${Number(day.slice(0, 4)) - yearsAgo}${day.slice(4)}`;
}

/** "2026-12-30" → "30 December 2026". */
export const dayText = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The answer to a registration. `coupon` only for someone who said yes to offers. */
export type Registered = {
  number: string;
  /** The last day of the warranty; null when no period applies or is set. */
  until: string | null;
  offers: boolean;
  coupon: { code: string; offer: string; minOrder: number } | null;
};
