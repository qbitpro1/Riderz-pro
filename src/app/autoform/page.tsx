import { STUDIO_SERVICES_LIVE } from "@/lib/data/studio";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/layout/PageHero";
import { AutoformSelector, type DesignCard } from "@/components/autoform/AutoformSelector";
import { BrandShopBar } from "@/components/catalog/BrandShopBar";
import { SectionHead } from "@/components/ui/Section";
import { Icon } from "@/components/ui/Icon";
import { DESIGN_FEATURES, NOT_IN_SOURCE, PRICE_NOTES } from "@/lib/autoform/catalog";
import { catalogSnapshot } from "@/lib/server/catalog";
import { productHref, type ProductDetail } from "@/lib/store/types";
import { rupees } from "@/lib/format";
import { pageMeta } from "@/lib/data/seo";
import { EnquiryButton } from "@/components/enquiry/Enquiry";

export const metadata: Metadata = pageMeta({
  title: "Autoform Seat Covers — Car-Specific Designs & Prices",
  description:
    "Genuine Autoform seat covers at Riderzpro. Designs in the Eco and Signature series, priced for 5-seater and 7-seater cars" + (STUDIO_SERVICES_LIVE ? ", with fitting available." : "."),
  path: "/autoform",
});

/** What a set costs for that many seat rows. Null when it isn't sold in that size. */
function rowPrice(d: ProductDetail, rows: "2" | "3"): { mrp: number; selling: number } | null {
  const v = d.options.find((o) => o.id === "rows")?.values.find((x) => x.id === rows);
  if (!v?.available || d.price === null) return null;
  const selling = d.price + v.priceDelta;
  return { selling, mrp: d.mrp === null ? selling : d.mrp + (v.mrpDelta ?? 0) };
}
const seriesOf = (d: ProductDetail): string => d.specs.find((x) => x.label === "Series")?.value ?? "Autoform";
const photoOf = (d: ProductDetail): string | null => { const i = d.images[0]; return i?.kind === "remote" ? i.src : null; };

/** Everything here is read from the listings, so a price changed in the admin panel is the price on this page too. */
export default async function AutoformPage() {
  const all = [...(await catalogSnapshot()).details.values()].filter((d) => d.brand === "autoform" && d.price !== null);
  const designs = all.flatMap((d) => {
    const two = rowPrice(d, "2");
    const three = rowPrice(d, "3");
    return d.group === "seat-covers" && d.code && two && three ? [{ d, two, three }] : [];
  });
  const mats = all.filter((d) => d.group === "floor-mats");
  const rest = all.filter((d) => d.group !== "floor-mats" && !designs.some((x) => x.d === d));

  const cards: DesignCard[] = designs.map(({ d, two, three }) => ({
    code: d.code!,
    href: productHref(d.slug),
    tagline: d.specs.find((x) => x.label === "Design")?.value ?? "",
    series: seriesOf(d),
    seriesGroup: /eco/i.test(seriesOf(d)) ? "ECO" : "PREMIUM",
    image: photoOf(d),
    price: { two, three },
  }));
  // One row per series and price.
  const byPrice = new Map<string, typeof designs>();
  for (const x of designs) {
    const k = [seriesOf(x.d), x.two.mrp, x.two.selling, x.three.mrp, x.three.selling].join("|");
    byPrice.set(k, [...(byPrice.get(k) ?? []), x]);
  }
  const bands = [...byPrice.values()];
  const cheapest = cards.length ? Math.min(...cards.map((c) => c.price.two.selling)) : null;

  return (
    <>
      <PageHero
        eyebrow="Genuine Autoform · Authorised Autoform reseller"
        title="Seats that look built in"
        blurb={`${cards.length} Autoform designs across the Eco and Signature series, cut to your car rather than pulled over it.${cheapest === null ? "" : ` From ${rupees(cheapest)} for a 5-seater set`}${STUDIO_SERVICES_LIVE ? ", with fitting available" : ""}.`}
        media="cockpitScreen"
        actions={[
          { href: "#designs", label: "Browse designs", variant: "primary" },
          {
            href: "#enquire",
            label: "Get a quote",
            variant: "outline",
          },
        ]}
      />

      <BrandShopBar brand="autoform" />

      <section className="section" id="designs">
        <div className="shell">
          <AutoformSelector designs={cards} />
        </div>
      </section>

      {/* what the manufacturer states ------------------------------- */}
      <section className="section border-y border-tint/8 bg-carbon">
        <div className="shell grid gap-8 lg:grid-cols-2 lg:items-start">
          <div>
            <SectionHead eyebrow="From the Autoform catalogue" title="What every design carries" />
            <ul className="grid gap-2 sm:grid-cols-2">
              {DESIGN_FEATURES.map((f) => (
                <li key={f} className="flex items-center gap-2 border border-tint/8 bg-tint/2 p-3 text-sm text-ash">
                  <Icon name="check" size={14} className="shrink-0 text-accent" />
                  {f}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-dim">
              These are the feature marks printed on every design page of the Autoform 2024
              catalogue, reproduced as stated.
            </p>
          </div>

          <div className="card border-gold/25 bg-gold/5 p-5">
            <p className="flex items-center gap-2 font-display text-sm font-extrabold uppercase text-gold">
              <Icon name="shield" size={16} />
              What we do not publish
            </p>
            <p className="mt-2 text-xs leading-relaxed text-chalk/85">
              Autoform doesn&apos;t state the following for each design, so we ask them instead of guessing:
            </p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {NOT_IN_SOURCE.map((n) => (
                <li key={n} className="chip text-[10px] text-dim">
                  {n}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-relaxed text-chalk/85">
              Airbag compatibility in particular is a safety question. Ask us and we will confirm it
              with Autoform for your exact car before anything is made.
            </p>
          </div>
        </div>
      </section>

      {/* series pricing --------------------------------------------- */}
      <section className="section">
        <div className="shell">
          <SectionHead
            eyebrow="Pricing"
            title="Priced by series and seat rows"
            blurb="Autoform prices by design series and by how many rows your car has. That is the whole of it — no hidden vehicle loading."
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-tint/12 text-left text-[10px] uppercase tracking-[0.14em] text-dim">
                  <th className="p-2.5">Series</th>
                  <th className="p-2.5">Designs</th>
                  <th className="p-2.5 text-right">5-seater MRP</th>
                  <th className="p-2.5 text-right">Riderzpro</th>
                  <th className="p-2.5 text-right">7-seater MRP</th>
                  <th className="p-2.5 text-right">Riderzpro</th>
                </tr>
              </thead>
              <tbody>
                {bands.map((band) => {
                  const { d, two, three } = band[0]!;
                  return (
                    <tr key={band.map((x) => x.d.slug).join()} className="border-b border-tint/8 align-top">
                      <td className="p-2.5 text-xs">{seriesOf(d)}</td>
                      <td className="max-w-sm p-2.5 text-[11px] text-dim">{band.map((x) => x.d.code).join(", ")}</td>
                      <td className="p-2.5 text-right text-xs tnum">{rupees(two.mrp)}</td>
                      <td className="p-2.5 text-right text-xs font-semibold tnum">{rupees(two.selling)}</td>
                      <td className="p-2.5 text-right text-xs tnum">{rupees(three.mrp)}</td>
                      <td className="p-2.5 text-right text-xs font-semibold tnum">{rupees(three.selling)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="mt-4 space-y-1.5">
            {PRICE_NOTES.map((n) => (
              <li key={n} className="flex items-start gap-2 text-xs text-dim">
                <Icon name="check" size={12} className="mt-0.5 shrink-0 text-accent" />
                {n}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* mats -------------------------------------------------------- */}
      <section className="section border-y border-tint/8 bg-carbon" id="mats">
        <div className="shell">
          <SectionHead
            eyebrow="Also from Autoform"
            title="Floor mats"
            blurb="Priced by design and by how many rows your car has, like the seat covers."
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-tint/12 text-left text-[10px] uppercase tracking-[0.14em] text-dim">
                  <th className="p-2.5">Design</th>
                  <th className="p-2.5">Colours</th>
                  <th className="p-2.5 text-right">2 rows</th>
                  <th className="p-2.5 text-right">3 rows</th>
                </tr>
              </thead>
              <tbody>
                {mats.map((d) => (
                  <tr key={d.slug} className="border-b border-tint/8">
                    <td className="p-2.5 text-xs">
                      <Link href={productHref(d.slug)} className="transition-colors hover:text-accent">{d.title}</Link>
                    </td>
                    <td className="p-2.5 text-[11px] text-ash">
                      {d.options.find((o) => o.id === "colour")?.values.filter((v) => v.available).map((v) => v.label).join(", ") || <span className="text-dim">Not specified</span>}
                    </td>
                    {(["2", "3"] as const).map((rows) => {
                      const p = rowPrice(d, rows);
                      return (
                        <td key={rows} className="p-2.5 text-right text-xs tnum">
                          {p ? <><span className="font-semibold">{rupees(p.selling)}</span>{p.mrp > p.selling && <span className="ml-2 text-dim line-through">{rupees(p.mrp)}</span>}</> : <span className="text-dim">Not available</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* accessories -------------------------------------------------- */}
      <section className="section" id="accessories">
        <div className="shell">
          <SectionHead
            eyebrow="Autoform accessories"
            title="The rest of the cabin"
          />
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {rest.map((d) => (
              <li key={d.slug} className="card card-hover">
                <Link href={productHref(d.slug)} className="block h-full p-4">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-dim">{d.groupName}</p>
                  <p className="mt-1 text-sm font-semibold leading-snug">{d.title}</p>
                  <p className="mt-2 flex items-baseline gap-2">
                    <span className="font-display text-base font-extrabold tnum">{rupees(d.price!)}</span>
                    {d.mrp !== null && d.mrp > d.price! && <span className="text-[11px] text-dim line-through tnum">{rupees(d.mrp)}</span>}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section border-t border-tint/8 bg-carbon">
        <div className="shell max-w-2xl">
          <div className="card p-6">
            <p className="font-display text-lg font-extrabold uppercase">{STUDIO_SERVICES_LIVE ? "Book a fitting" : "Made for your car"}</p>
            <p className="mt-2 text-sm text-ash">
              Autoform sets are made to order for your car. We take the order, confirm the pattern for
              your exact variant{STUDIO_SERVICES_LIVE ? ", and arrange the fitting with you" : " before it is made"}.
            </p>
            {STUDIO_SERVICES_LIVE ? (
              <>
                <EnquiryButton id="enquire" topic="installation" message={"Hi Riderzpro, I want to book Autoform seat cover fitting. My car is: "} className="btn btn-primary btn-block mt-5">
                  Ask about Autoform installation
                </EnquiryButton>
                <Link href="/garage" className="btn btn-outline btn-block mt-3">
                  Installation
                </Link>
              </>
            ) : (
              <EnquiryButton id="enquire" topic="product" message={"Hi Riderzpro, I have a question about Autoform seat covers. My car is: "} className="btn btn-primary btn-block mt-5">
                Ask about your car
              </EnquiryButton>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
