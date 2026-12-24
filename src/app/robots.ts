import type { MetadataRoute } from "next";
import { SITE } from "@/lib/data/site";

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
        disallow: ["/admin", "/api", "/account", "/cart", "/store", "/vendor/dashboard", "/vendor/onboarding", "/vendor/pending", "/rider/dashboard", "/*?*sort=", "/*?*max=", "/*?*q="],
      },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
