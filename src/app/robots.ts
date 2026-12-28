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
        // The cart, accounts, dashboards and shop screens are not listed: each says "noindex" itself, and a search
        // engine that may not open a page never reads that and can still list its address.
        disallow: ["/admin", "/api", "/*?*sort=", "/*?*max=", "/*?*q="],
      },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
