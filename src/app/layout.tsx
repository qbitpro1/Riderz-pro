import type { Metadata, Viewport } from "next";
import { Archivo, Inter } from "next/font/google";
import localFont from "next/font/local";
import { Suspense } from "react";
import "./globals.css";
import { Header } from "@/components/layout/Header";
import { BottomNav } from "@/components/layout/BottomNav";
import { AssistantFab } from "@/components/layout/AssistantFab";
import { PageProgress } from "@/components/layout/PageProgress";
import { Footer } from "@/components/layout/Footer";
import { SiteChrome } from "@/components/layout/SiteChrome";
import { SiteTranslate } from "@/components/i18n/SiteTranslate";
import { CartProvider } from "@/components/cart/CartContext";
import { AccountProvider } from "@/components/account/AccountContext";
import { VisitCounter } from "@/components/layout/VisitCounter";
import { WishlistSignIn } from "@/components/wishlist/WishlistSignIn";
import { menuGroups } from "@/lib/server/listing";
import { GstProvider } from "@/components/tax/GstContext";
import { gstRegistered } from "@/lib/invoice/supplier";
import { DeliveryProvider } from "@/components/cart/DeliveryContext";
import { shownDelivery } from "@/lib/server/site-settings";
import { SITE } from "@/lib/data/site";
import { ORGANIZATION_ID, ldJson, organizationLd } from "@/lib/data/seo";
import { THEME_COLOR, THEME_SCRIPT } from "@/components/theme/theme";
import { InlineScript } from "@/components/theme/InlineScript";

const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
  weight: ["600", "700", "800"],
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

// The rupee sign alone, cut from the same two fonts (Google Fonts, SIL Open Font License). Google keeps
// it in the "latin-ext" files, so every page with a price loaded 117 KB more for one character.
const interRupee = localFont({
  src: "./fonts/inter-rupee.woff2",
  weight: "100 900",
  variable: "--font-inter-rupee",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+20B9" }],
});
const archivoRupee = localFont({
  src: "./fonts/archivo-rupee.woff2",
  weight: "600 800",
  variable: "--font-archivo-rupee",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+20B9" }],
});

const DEFAULT_TITLE = "Riderzpro: Car & Bike Accessories";

/** Codes that prove to Google and Bing that this site is ours. Optional, and never secret: they are in every page. */
const google = process.env.GOOGLE_SITE_VERIFICATION?.trim();
const bing = process.env.BING_SITE_VERIFICATION?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: DEFAULT_TITLE, template: "%s | Riderzpro" },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: [
    "car accessories",
    "bike accessories",
    "car covers",
    "bike covers",
    "car accessories online India",
    "car seat covers",
    "car floor mats",
    "car audio",
    "car lighting",
    "off-road accessories",
    "SUV accessories",
    "Thar accessories",
    "Fortuner accessories",
    "Riderzpro",
  ],
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: SITE.name,
    title: DEFAULT_TITLE,
    description: SITE.description,
  },
  twitter: { card: "summary_large_image", title: DEFAULT_TITLE, description: SITE.description },
  robots: { index: true, follow: true },
  verification: { ...(google ? { google } : {}), ...(bing ? { other: { "msvalidate.01": bing } } : {}) },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// /shop?q= is read by the catalogue filters, so this search action really searches.
const WEBSITE_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE.url}/#website`,
  name: SITE.name,
  url: SITE.url,
  publisher: { "@id": ORGANIZATION_ID },
  potentialAction: {
    "@type": "SearchAction",
    target: { "@type": "EntryPoint", urlTemplate: `${SITE.url}/shop?q={search_term_string}` },
    "query-input": "required name=search_term_string",
  },
};

// Every page reads the product catalogue and its menus from the database (src/lib/server/catalog.ts).
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The menus hide empty shelves; without the database they show every shelf rather than fail.
  const [groups, delivery] = await Promise.all([menuGroups().catch(() => undefined), shownDelivery()]);
  return (
    // `data-theme` is corrected before paint by THEME_SCRIPT, hence suppressHydrationWarning.
    <html lang="en-IN" data-theme="light" className={`${archivo.variable} ${inter.variable} ${archivoRupee.variable} ${interRupee.variable}`} suppressHydrationWarning>
      <head>
        <InlineScript html={THEME_SCRIPT} />
      </head>
      <body>
        <script
          type="application/ld+json"
          // Structured data for the store, rendered once at the root.
          dangerouslySetInnerHTML={{ __html: ldJson(organizationLd(delivery)) }}
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(WEBSITE_SCHEMA) }} />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:bg-accent focus:px-4 focus:py-2 focus:font-display focus:text-sm focus:text-on-accent"
        >
          Skip to content
        </a>
        <Suspense fallback={null}>
          <PageProgress />
        </Suspense>
        <VisitCounter />
        <GstProvider registered={gstRegistered()}>
        <AccountProvider>
        <DeliveryProvider rule={delivery}>
        <CartProvider>
          <SiteChrome part="header">
            <Header liveGroups={groups} />
            <SiteTranslate />
          </SiteChrome>
          <main id="main">{children}</main>
          <SiteChrome part="footer">
            <Footer liveGroups={groups} />
            <BottomNav />
            <AssistantFab />
            <Suspense fallback={null}>
              <WishlistSignIn />
            </Suspense>
          </SiteChrome>
        </CartProvider>
        </DeliveryProvider>
        </AccountProvider>
        </GstProvider>
      </body>
    </html>
  );
}
