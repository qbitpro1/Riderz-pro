export const SITE = {
  name: "Riderzpro",
  tagline: "CAR & BIKE ACCESSORIES",
  support: "Your Car. Your Build. Your Ride.",
  description:
    "Riderzpro sells car and bike accessories online in India: car covers, bike covers, seat covers, floor mats, car audio, lighting and off-roading parts, from its own range, known brands and approved sellers.",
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
