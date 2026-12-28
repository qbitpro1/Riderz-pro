import { STUDIO_SERVICES_LIVE } from "@/lib/data/studio";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHero, Breadcrumbs } from "@/components/layout/PageHero";
import { CatalogBrowser } from "@/components/catalog/CatalogBrowser";
import { SectionHead } from "@/components/ui/Section";
import { Icon } from "@/components/ui/Icon";
import { Accordion } from "@/components/ui/Accordion";
import { LANDING_MODELS, findModelBySlug } from "@/lib/data/vehicles";
import { filtersFromQuery, sortItems, type CatalogQuery } from "@/lib/catalog";
import { listingOf } from "@/lib/catalog/listing";
import { listingItems } from "@/lib/server/listing";
import { FACELIFT_CONVERSIONS } from "@/lib/data/services";
import { rupees } from "@/lib/format";
import type { MediaKey } from "@/lib/media";
import { breadcrumbLd, itemListLd, ldJson, pageMeta } from "@/lib/data/seo";
import { EnquiryButton } from "@/components/enquiry/Enquiry";

export function generateStaticParams() {
  return LANDING_MODELS.map((m) => ({ vehicle: m.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ vehicle: string }>;
}): Promise<Metadata> {
  const { vehicle } = await params;
  const model = findModelBySlug(vehicle);
  if (!model) return {};
  // Named after what is really listed for this car, the made-for-it kinds first.
  const kinds = kindsFor((await listingItems(`car:${model.slug}`).catch(() => null)) ?? [], model.offroad);
  const title = `${model.brand} ${model.name} Accessories${STUDIO_SERVICES_LIVE ? " & Modification" : ""}${kinds.length > 1 ? `: ${kinds[0]} & ${kinds[1]}` : ""}`;
  return pageMeta({
    title,
    description: `${model.brand} ${model.name} accessories online${kinds.length ? `: ${kinds.map((k) => k.toLowerCase()).join(", ")}` : ""}. See what is listed for your ${model.name}, with prices and delivery across India.`,
    path: `/accessories/${model.slug}`,
  });
}

const KINDS: [string, string][] = [
  ["Car covers", "Car Covers"],
  ["7D mats", "Floor Mats"],
  ["9D mats", "Floor Mats"],
  ["Seat covers", "Seat Covers"],
  ["Projector headlamps", "Lights"],
  ["Component speakers", "Speakers"],
  ["Side steps", "Side Steps"],
  ["Recovery boards", "Off-Road Gear"],
];
const kindsFor = (items: { sub: string; buyable: boolean }[], offroad = false): string[] => {
  const here = new Set(items.filter((i) => i.buyable).map((i) => i.sub));
  return [...new Set(KINDS.filter(([sub]) => here.has(sub) && (offroad || sub !== "Recovery boards")).map(([, name]) => name))];
};

const HERO_MEDIA: Record<string, MediaKey> = {
  thar: "suvDesertRocks",
  "thar-roxx": "suvGrille",
  "scorpio-n": "suvGrille",
  xuv700: "suvSnowRoad",
  jimny: "suvDesertTrail",
  brezza: "crossoverTeal",
  swift: "cityNightRain",
  fortuner: "suvSnowRoad",
  hilux: "defenderSaltFlat",
  "innova-crysta": "cockpitScreen",
  creta: "crossoverTeal",
  venue: "frontGrilleRed",
  harrier: "suvDesertTrail",
  nexon: "crossoverTeal",
  seltos: "frontGrilleRed",
  city: "luxurySaloonMotion",
  gurkha: "defenderSaltFlat",
  "d-max-v-cross": "suvDesertRocks",
  taigun: "coupeGrey",
  compass: "suvSnowRoad",
  wrangler: "suvDesertRocks",
  "3-series": "sportSaloonBlue",
  glc: "awdSnow",
  defender: "defenderSaltFlat",
};

export default async function VehicleAccessoriesPage({
  params,
  searchParams,
}: {
  params: Promise<{ vehicle: string }>;
  searchParams: Promise<CatalogQuery>;
}) {
  const { vehicle } = await params;
  const filters = filtersFromQuery(await searchParams);
  const model = findModelBySlug(vehicle);
  if (!model) notFound();

  const list = `car:${model.slug}`;
  const products = (await listingItems(list)) ?? [];
  const facelift = !STUDIO_SERVICES_LIVE ? [] : FACELIFT_CONVERSIONS.filter((f) => f.modelSlug === model.slug);

  const recommended = [
    "Floor mats and interior protection",
    "Seat covers cut to your seat pattern",
    "LED and projector lighting",
    "Audio — speakers, DSP, deadening",
    model.offroad ? "Off-road recovery and protection" : "Performance intake and exhaust",
    ...(STUDIO_SERVICES_LIVE
      ? ["PPF and ceramic coating", "Body kits and styling", model.offroad ? "Lift kits and all-terrain tyres" : "Suspension and braking upgrades"]
      : ["Car covers", "Boot organisers and phone holders"]),
  ];

  const faq = [
    {
      q: `Do these parts fit every ${model.name} variant?`,
      a: `We stock variant-specific parts wherever the ${model.name} differs between trims — bumpers, lamp housings, seat patterns and speaker sizes all change between variants. Tell us your variant and year and we confirm before dispatch.`,
    },
    ...(!STUDIO_SERVICES_LIVE ? [] : [
    {
      q: `How long does a full ${model.name} build take?`,
      a: "A lighting and audio package is usually two days. A full exterior and interior build runs three to six weeks depending on paint and parts lead times. We give you a dated schedule before we start.",
    },
    {
      q: "Will modifications affect my warranty or insurance?",
      a: "Bolt-on accessories generally do not affect a manufacturer warranty. Structural, suspension and engine work can, and some modifications need to be declared to your insurer or endorsed on your RC. We tell you which is which before we begin, in writing.",
    },
    {
      q: "Can I get everything done in one visit?",
      a: `Yes. Bring the ${model.name} in once and we sequence the work — trim shop, paint, audio and mechanical — so it leaves finished rather than coming back four times.`,
    },
    ]),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: "Home", path: "/" }, { name: "Shop", path: "/shop" }, { name: `${model.brand} ${model.name} accessories`, path: `/accessories/${model.slug}` }])) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(itemListLd(`${model.brand} ${model.name} accessories`, sortItems(products, "popular").slice(0, 24).map((i) => ({ name: i.title, path: i.href })))) }} />
      <PageHero
        eyebrow={`${model.brand} ${model.name}`}
        title={`${model.name.toUpperCase()} ACCESSORIES${STUDIO_SERVICES_LIVE ? " & MODIFICATION" : ""}.`}
        blurb={
          model.blurb ??
          `Everything for the ${model.brand} ${model.name} — accessories, lighting, audio, interiors, protection and ${
            model.offroad ? "off-road hardware" : "performance parts"
          }. Tell us your variant and year if you want fitment confirmed before you order.`
        }
        media={HERO_MEDIA[model.slug] ?? "openRoadRear"}
        actions={[
          { href: "#parts", label: "Shop parts", variant: "primary" },
          ...(STUDIO_SERVICES_LIVE ? [{ href: "/build", label: "Build this car", variant: "outline" as const }] : []),
        ]}
        size="sm"
      >
        <ul className="mt-7 flex flex-wrap gap-2">
          {model.variants.map((v) => (
            <li key={v} className="chip">
              {v}
            </li>
          ))}
        </ul>
      </PageHero>

      <section className="section" id="parts">
        <div className="shell">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Shop", href: "/shop" },
              { label: `${model.name} accessories` },
            ]}
          />
          <SectionHead
            eyebrow="Confirmed fitment"
            title={`PARTS THAT FIT YOUR ${model.name.toUpperCase()}.`}
            blurb={`${products.length} products currently listed for the ${model.name}, plus everything else we stock but haven't put online yet.`}
          />
          <CatalogBrowser listing={listingOf(list, products, filters)} initial={filters} />
        </div>
      </section>

      <section className="section border-y border-tint/8 bg-carbon">
        <div className="shell grid gap-8 lg:grid-cols-[1fr_1.15fr]">
          <SectionHead
            eyebrow="Where to start"
            title={`WHERE ${model.name.toUpperCase()} OWNERS USUALLY START.`}
            blurb="The upgrades that suit most cars like this one. Tell us how you use yours and we will narrow it down."
          />
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {recommended.map((r) => (
              <li key={r} className="flex items-start gap-2.5 border border-tint/8 bg-tint/2 p-3 text-sm text-ash">
                <Icon name="check" size={15} className="mt-0.5 shrink-0 text-accent" />
                {r}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {facelift.length > 0 && (
        <section className="section">
          <div className="shell">
            <SectionHead
              eyebrow="Facelift & body kits"
              title="Make it look new again"
              href="/body-kits"
              hrefLabel="All conversions"
            />
            <ul className="grid gap-4 md:grid-cols-2">
              {facelift.map((f) => (
                <li key={f.slug} className="card p-5">
                  <p className="text-xs text-dim">{f.from}</p>
                  <p className="mt-1 font-display text-xl font-extrabold uppercase">{f.to}</p>
                  <p className="mt-3 font-display text-lg text-accent tnum">From {rupees(f.price)}</p>
                  <p className="mt-1 text-xs text-dim">{f.duration} to fit</p>
                  <ul className="mt-4 space-y-1.5">
                    {f.includes.map((i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-ash">
                        <Icon name="check" size={12} className="mt-0.5 shrink-0 text-accent" />
                        {i}
                      </li>
                    ))}
                  </ul>
                  <EnquiryButton topic="fitment" message={`Hi Riderzpro, I want a quote for: ${f.to} on my ${f.from}.`} className="btn btn-outline btn-sm btn-block mt-5">
                    Get a quote
                  </EnquiryButton>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="section">
        <div className="shell grid gap-8 lg:grid-cols-2 lg:items-start">
          <div>
            <SectionHead eyebrow="Questions" title={`${model.name.toUpperCase()} FAQs.`} />
            <Accordion items={faq} />
          </div>
          <div className="card p-6">
            <p className="font-display text-lg font-extrabold uppercase">
              Not sure what suits your {model.name}?
            </p>
            <p className="mt-2 text-sm text-ash">
              Send us your variant, year and what you want the car to do. We&apos;ll come back with two or
              three options at different budgets — not a catalogue dump.
            </p>
            <EnquiryButton topic="fitment" message={`Hi Riderzpro, I drive a ${model.brand} ${model.name}. I'm looking for: `} className="btn btn-primary btn-block mt-5">
              Ask about your {model.name}
            </EnquiryButton>
            <Link href="/garage" className="btn btn-outline btn-block mt-3">
              {STUDIO_SERVICES_LIVE ? "Ask about installation" : "How installation works"}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
