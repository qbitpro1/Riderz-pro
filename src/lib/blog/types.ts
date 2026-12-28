import type { Shelf } from "@/lib/data/shelves";

/**
 * THE BLOG: guides at /blog, written as data in ./articles (one file per article, listed in ./index).
 *
 * Text may hold **bold** and [links](/shop). Prices, stock and product names are never typed into an article:
 * the "from" and "products" blocks read them from the catalogue when the page is shown.
 * How to add one, in plain words: docs/SEO_GUIDE.md. src/lib/blog/blog.test.ts checks every article.
 */

export type ShelfKey = `${Shelf["department"]}/${string}`;

export type Block =
  | { p: string }
  | { h2: string }
  | { h3: string }
  | { ul: string[] }
  | { ol: string[] }
  | { table: { caption: string; head: string[]; rows: string[][] } }
  | { note: string }
  /** A sentence with {price}: the lowest price on that shelf now. Not shown while nothing there is on sale. */
  | { from: { shelf: ShelfKey; text: string } }
  /** Live product cards. `slugs` first, then the shelf's most popular, up to `limit` (3). Nothing on sale, no row. */
  | { products: { shelf: ShelfKey; title: string; slugs?: string[]; limit?: number } };

export type Topic = "covers" | "interior" | "audio";

export type Article = {
  slug: string;
  topic: Topic;
  /** The headline (h1). */
  title: string;
  /** What Google shows as the title, at most 65 characters with " | Riderzpro" when there is room. */
  metaTitle: string;
  /** Under the headline and in search results: 70 to 160 characters. */
  description: string;
  /** Day it was first published, and of the last real change: YYYY-MM-DD. */
  date: string;
  updated?: string;
  /** A picture that is already ours, under /public. `cut`: a product on a see-through background. */
  image: { src: string; alt: string; width: number; height: number; cut?: boolean };
  blocks: Block[];
  /** Questions people really ask, answered on the page. */
  faq: { q: string; a: string }[];
  /** Pages the facts come from. */
  sources?: { name: string; url: string }[];
  /** Two or three other articles. */
  related: string[];
  /** Where to go in the shop from here. */
  shop: { label: string; href: string }[];
};
