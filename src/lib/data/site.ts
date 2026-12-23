export const SITE = {
  name: "Riderzpro",
  tagline: "CAR & BIKE ACCESSORIES",
  support: "Your Car. Your Build. Your Ride.",
  description:
    "Riderzpro makes and sells car accessories in India — interior, exterior, multimedia, covers and guards, utilities, lighting and off-roading parts, fitment-checked for your car, with installation available.",
  url: "https://riderzpro.com",
  phone: "+91 98118 86661",
  phoneHref: "tel:+919811886661",
  email: "admin@riderzpro.com",
  // No social media accounts yet: add their links here (and in the footer) when they exist.
  hours: "Mon – Sat · 9:30 AM – 8:00 PM · Sunday by appointment",
  /**
   * The name the website and emails use for the business. The registered company name, its GSTIN and its
   * registered office are server settings (INVOICE_*, src/lib/invoice/supplier.ts), never written here.
   */
  legalName: "Riderzpro",
} as const;

export type Location = {
  slug: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  mapUrl: string;
  embedQuery: string;
  services: string[];
  bays: number;
  flagship?: boolean;
};

/**
 * Walk-in garages. Empty: the earlier Bengaluru, Hyderabad and Pune entries were demo content. Pages
 * that list garages hide that section while this is empty. Add a real garage here to show it again.
 */
export const LOCATIONS: Location[] = [];

