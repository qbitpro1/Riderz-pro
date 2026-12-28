import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { articleHref, articlesBySlug } from "@/lib/blog";

/** A short list of guides, as text only: on shelf and product pages and the home page. */
export function GuideLinks({ slugs, title = "Guides", id = "guides" }: { slugs: string[]; title?: string; id?: string }) {
  const articles = articlesBySlug(slugs);
  if (articles.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="font-display text-lg font-bold">
        {title}
      </h2>
      <ul className="mt-3 divide-y divide-tint/10 border-y border-tint/10">
        {articles.map((a) => (
          <li key={a.slug}>
            <Link href={articleHref(a.slug)} className="group flex min-h-11 items-center justify-between gap-4 py-3 text-sm font-semibold hover:text-accent md:text-base">
              {a.title}
              <Icon name="arrow" size={15} className="shrink-0 text-accent" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
