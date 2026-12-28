import { ORGANIZATION_ID, absUrl } from "@/lib/data/seo";
import { TOPICS, articleHref, isoDate, type Article } from "./index";

/** Google's Article fields (https://developers.google.com/search/docs/appearance/structured-data/article). */
export function articleLd(a: Article) {
  const url = absUrl(articleHref(a.slug));
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: a.title,
    description: a.description,
    image: [`${url}/share.png`, absUrl(a.image.src)],
    datePublished: isoDate(a.date),
    dateModified: isoDate(a.updated ?? a.date),
    author: { "@type": "Organization", name: "Riderzpro team", url: absUrl("/blog#about") },
    publisher: { "@id": ORGANIZATION_ID },
    mainEntityOfPage: url,
    articleSection: TOPICS[a.topic],
    inLanguage: "en-IN",
  };
}
