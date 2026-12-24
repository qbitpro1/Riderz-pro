import { STUDIO_SERVICES_LIVE } from "@/lib/data/studio";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/layout/PageHero";
import { SectionHead } from "@/components/ui/Section";
import { Reveal } from "@/components/ui/Reveal";
import { ReviewCard } from "@/components/community/Cards";
import { approvedReviews, siteStats } from "@/lib/server/reviews";
import { pageMeta } from "@/lib/data/seo";
import { EnquiryButton } from "@/components/enquiry/Enquiry";

export const metadata: Metadata = pageMeta({
  title: "Why Riderzpro",
  description:
    "How Riderzpro works: prices you can see, parts listed by car, approved sellers and a refund if a part we confirmed doesn't fit.",
  path: "/why-riderzpro",
});

/** Only what the site itself does and the policies promise. */
const PRINCIPLES = [
  {
    title: "Prices you can see",
    body: "Every product that can be ordered shows its price, and delivery is shown before you order. Nothing is added afterwards.",
  },
  {
    title: "Shop by your car",
    body: "Save your car once and the shop shows what is listed for it. Not sure about a part? Ask us before you order.",
  },
  {
    title: "Refund if it doesn't fit",
    body: "If a part we confirmed for your car doesn't fit, we collect it at our cost and refund you in full.",
  },
  {
    title: "Approved sellers only",
    body: "Products of other sellers come from businesses we check and approve before they can list.",
  },
  {
    title: "A bill with every order",
    body: "It is in My orders once your order is confirmed, ready to print or save.",
  },
  STUDIO_SERVICES_LIVE
    ? { title: "Within the law", body: "We work within the Central Motor Vehicles Rules and turn down work that cannot be made road-legal." }
    : { title: "Returns within 7 days", body: "Unused items in their original packaging can come back within 7 days of delivery. Made-to-order items only if they are defective or don't fit as specified." },
];

export default async function WhyPage() {
  const [REVIEWS, STATS] = await Promise.all([approvedReviews(6), siteStats()]);
  return (
    <>
      <PageHero
        eyebrow="Why Riderzpro"
        title="What you can count on"
        blurb="Accessories from our own range, known brands and approved sellers, and one number to call when something isn't right."
        media="garageHeadlights"
        size="sm"
      >
        {STATS.length > 0 && <dl className="mt-8 grid max-w-2xl grid-cols-2 gap-x-6 gap-y-5 border-t border-tint/12 pt-6 md:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.label}>
              <dd className="font-display text-2xl font-extrabold tnum">{s.value}</dd>
              <dt className="mt-1 text-[11px] uppercase tracking-[0.14em] text-dim">{s.label}</dt>
            </div>
          ))}
        </dl>}
      </PageHero>

      <section className="section">
        <div className="shell">
          <SectionHead eyebrow="How we work" title="Six things to know" />
          <ul className="grid gap-px overflow-hidden border border-tint/8 bg-tint/8 md:grid-cols-2 lg:grid-cols-3">
            {PRINCIPLES.map((p, i) => (
              <li key={p.title} className="bg-void p-6">
                <Reveal delay={(i % 3) * 60}>
                  <p className="font-display text-base font-extrabold uppercase tracking-[-0.01em]">
                    {p.title}
                  </p>
                  <p className="mt-2.5 text-sm leading-relaxed text-ash">{p.body}</p>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="shell">
          {REVIEWS.length > 0 && (
            <>
              <SectionHead eyebrow="Customers" title="JUDGE US ON THIS." />
              <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {REVIEWS.map((r) => (
                  <li key={r.id}>
                    <ReviewCard review={r} />
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="card mt-8 flex flex-col items-start justify-between gap-4 p-6 md:flex-row md:items-center">
            <div>
              <p className="font-display text-lg font-extrabold uppercase">Start somewhere</p>
              <p className="mt-1 text-sm text-ash">
                Find a part for your car, or ask us which one fits.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/shop" className="btn btn-primary btn-sm">
                Shop accessories
              </Link>
              <EnquiryButton topic="other" message={"Hi Riderzpro, I'd like to talk about my car."} className="btn btn-primary btn-sm">
                Ask us anything
              </EnquiryButton>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
