import type { MetadataRoute } from "next";
import { SITE } from "@/lib/data/site";
import { STUDIO_PATHS, STUDIO_SERVICES_LIVE } from "@/lib/data/studio";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        // The longest rule wins: product photos (/api/files, and their resized copies, whose address ends in
        // "q=75") may be shown in image search although /api and search results (?q=) stay out.
        allow: ["/", "/api/files/", "/_next/image"],
        // Filtered / sorted catalogue views duplicate the clean pages (which carry canonicals).
        // /store is a seller's Offline Store screen and /account a customer's own pages (signed-in only).
        // /sellers (public storefronts and product pages) stays allowed.
        // Seller and rider dashboards are signed-in only, like /account.
        disallow: ["/admin", "/api", "/account", "/cart", "/store", "/vendor/dashboard", "/vendor/onboarding", "/vendor/pending", "/rider/dashboard", "/*?*sort=", "/*?*max=", "/*?*q=",
          // Studio pages stay out of search engines until the studio takes bookings (src/lib/data/studio.ts).
          ...(STUDIO_SERVICES_LIVE ? [] : STUDIO_PATHS)],
      },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
