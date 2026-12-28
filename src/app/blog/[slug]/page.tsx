import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleBody, Rich } from "@/components/blog/ArticleBody";
import { ArticleCard, ArticlePicture } from "@/components/blog/ArticleCard";
import { Breadcrumbs } from "@/components/layout/PageHero";
import { Icon } from "@/components/ui/Icon";
import { ARTICLES, TOPICS, anchor, articleHref, articlesBySlug, findArticle, isoDate, readableDate, readingMinutes } from "@/lib/blog";
import { FEED } from "@/lib/blog/feed";
import { articleLd } from "@/lib/blog/ld";
import { breadcrumbLd, ldJson, pageMeta } from "@/lib/data/seo";

type Params = Promise<{ slug: string }>;

export const generateStaticParams = () => ARTICLES.map((a) => ({ slug: a.slug }));

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const a = findArticle((await params).slug);
  if (!a) return {};
  const path = articleHref(a.slug);
  const meta = pageMeta({ title: a.metaTitle, ogTitle: a.title, description: a.description, path, image: `${path}/share.png`, imageAlt: a.image.alt, type: "article" });
  return {
    ...meta,
    alternates: { ...meta.alternates, types: FEED },
    openGraph: { ...meta.openGraph, type: "article", publishedTime: isoDate(a.date), modifiedTime: isoDate(a.updated ?? a.date), section: TOPICS[a.topic], images: [{ url: `${path}/share.png`, width: 1200, height: 630, alt: a.image.alt }] },
  };
}

export default async function ArticlePage({ params }: { params: Params }) {
  const a = findArticle((await params).slug);
  if (!a) notFound();
  const contents = [...a.blocks.flatMap((b) => ("h2" in b ? [b.h2] : [])), ...(a.faq.length ? ["Common questions"] : [])];
  const toc = (
    <ol className="space-y-0.5">
      {contents.map((h) => (
        <li key={h}>
          <a href={`#${anchor(h)}`} className="flex min-h-11 items-center text-sm leading-snug text-ash hover:text-accent lg:min-h-9">{h}</a>
        </li>
      ))}
    </ol>
  );

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(articleLd(a)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }, { name: a.title, path: articleHref(a.slug) }])) }} />

      <article className="pb-12 pt-20 md:pb-16 md:pt-28">
        <div className="shell">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Blog", href: "/blog" }, { label: TOPICS[a.topic], href: `/blog#${a.topic}` }]} />
          <header className="max-w-3xl">
            <h1 className="text-balance font-display text-[clamp(1.9rem,6.6vw,3.25rem)] font-extrabold leading-[1.05] tracking-[-0.03em]">{a.title}</h1>
            <p className="mt-4 text-base leading-relaxed text-ash md:text-lg">{a.description}</p>
            <p className="mt-4 text-sm text-dim">
              By the <Link href="/blog#about" className="underline underline-offset-4 hover:text-accent">Riderzpro team</Link> ·{" "}
              {a.updated ? "Updated " : ""}
              <time dateTime={a.updated ?? a.date}>{readableDate(a.updated ?? a.date)}</time> · {readingMinutes(a)} min read
            </p>
          </header>

          <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,46rem)_minmax(0,1fr)] lg:gap-16">
            <div className="min-w-0">
              <ArticlePicture article={a} sizes="(min-width:1024px) 736px, 94vw" className="aspect-[16/9]" priority />
              <details className="group mt-6 border-y border-tint/12 lg:hidden">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between font-display text-sm font-bold [&::-webkit-details-marker]:hidden">
                  On this page
                  <Icon name="chevron" size={13} className="rotate-90 text-accent transition-transform group-open:-rotate-90" />
                </summary>
                <nav aria-label="On this page" className="pb-3">{toc}</nav>
              </details>

              <div className="mt-8">
                <ArticleBody blocks={a.blocks} />
              </div>

              {a.faq.length > 0 && (
                <section className="mt-12" aria-labelledby={anchor("Common questions")}>
                  <h2 id={anchor("Common questions")} className="scroll-mt-28 font-display text-2xl font-bold md:text-[1.75rem]">Common questions</h2>
                  <dl className="mt-4 divide-y divide-tint/12 border-y border-tint/12">
                    {a.faq.map((f) => (
                      <div key={f.q} className="py-5">
                        <dt className="font-semibold">{f.q}</dt>
                        <dd className="mt-2 text-base leading-relaxed text-ash"><Rich text={f.a} /></dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}

              {a.sources && (
                <section className="mt-10" aria-labelledby="sources">
                  <h2 id="sources" className="text-sm font-semibold">Where the facts come from</h2>
                  <ul className="mt-2 space-y-1 text-sm text-ash">
                    {a.sources.map((s) => (
                      <li key={s.url}>
                        <a href={s.url} rel="noopener" target="_blank" className="inline-block py-1 underline underline-offset-4 hover:text-accent">{s.name}</a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <div className="mt-10 flex flex-wrap gap-3">
                {a.shop.map((s, i) => (
                  <Link key={s.href} href={s.href} className={`btn ${i === 0 ? "btn-primary" : "btn-outline"}`}>{s.label}</Link>
                ))}
              </div>
            </div>

            <div className="hidden lg:block">
              <nav aria-label="On this page" className="sticky top-28 border-l border-tint/15 pl-6">
                <p className="mb-2 font-display text-sm font-bold">On this page</p>
                {toc}
              </nav>
            </div>
          </div>
        </div>
      </article>

      <section className="section border-t border-tint/8 bg-carbon" aria-labelledby="related">
        <div className="shell">
          <h2 id="related" className="display-3 mb-6">Read next</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {articlesBySlug(a.related).map((r) => (
              <li key={r.slug}><ArticleCard article={r} /></li>
            ))}
          </ul>
          <Link href="/blog" className="mt-6 inline-flex min-h-11 items-center font-semibold underline decoration-accent decoration-2 underline-offset-4">All guides</Link>
        </div>
      </section>
    </>
  );
}
