import type { Metadata } from "next";
import Link from "next/link";
import { ArticleCard } from "@/components/blog/ArticleCard";
import { Breadcrumbs } from "@/components/layout/PageHero";
import { ARTICLES, TOPICS, articleHref, type Topic } from "@/lib/blog";
import { FEED } from "@/lib/blog/feed";
import { breadcrumbLd, itemListLd, ldJson, pageMeta } from "@/lib/data/seo";

const meta = pageMeta({
  title: "Car & Bike Care Guides: Covers, Mats, Seats & Audio",
  description: "Plain guides from Riderzpro: how to choose a car or bike cover, which floor mats and seat covers suit you, and how to match car speakers and amplifiers.",
  path: "/blog",
});
export const metadata: Metadata = { ...meta, alternates: { ...meta.alternates, types: FEED } };

export default function BlogPage() {
  const topics = (Object.keys(TOPICS) as Topic[]).map((t) => ({ id: t, name: TOPICS[t], list: ARTICLES.filter((a) => a.topic === t) })).filter((t) => t.list.length > 0);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }])) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(itemListLd("Riderzpro guides", ARTICLES.map((a) => ({ name: a.title, path: articleHref(a.slug) })))) }} />
      <section className="border-b border-tint/8 bg-carbon pb-10 pt-24 md:pb-14 md:pt-32">
        <div className="shell">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Blog" }]} />
          <h1 className="display-2 max-w-3xl text-balance">Know before you buy</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-ash">
            Short, practical guides on covers, mats, seat covers and car audio for Indian roads and weather.
          </p>
          <nav aria-label="Topics" className="mt-6 flex flex-wrap gap-2">
            {topics.map((t) => (
              <a key={t.id} href={`#${t.id}`} className="chip min-h-11 px-4 hover:border-accent hover:text-accent">
                {t.name}
              </a>
            ))}
          </nav>
        </div>
      </section>

      {topics.map((t) => (
        <section key={t.id} id={t.id} aria-labelledby={`${t.id}-title`} className="section scroll-mt-16">
          <div className="shell">
            <h2 id={`${t.id}-title`} className="display-3 mb-6">{t.name}</h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {t.list.map((a) => (
                <li key={a.slug}><ArticleCard article={a} topic={false} /></li>
              ))}
            </ul>
          </div>
        </section>
      ))}

      <section id="about" aria-labelledby="about-title" className="section scroll-mt-16 border-t border-tint/8 bg-carbon">
        <div className="shell">
          <div className="max-w-2xl">
            <h2 id="about-title" className="font-display text-xl font-bold">How we write these guides</h2>
            <p className="mt-3 text-sm leading-relaxed text-ash md:text-base">
              The Riderzpro team puts them together. We use AI tools to help with research and drafting. What we say about our products comes from their product
              pages, and prices are read from the shop when you open the page. Facts from outside are linked under the guide. We don&apos;t run a test
              lab, so we don&apos;t give test results or ratings of our own.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-ash md:text-base">
              Found a mistake, or have a question we haven&apos;t answered?{" "}
              <Link href="/contact" className="font-semibold text-chalk underline decoration-accent decoration-2 underline-offset-4">Tell us</Link>.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
