import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/layout/PageHero";
import { WarrantyForm } from "@/components/warranty/WarrantyForm";
import { pageMeta } from "@/lib/data/seo";
import { ALL_MODELS } from "@/lib/data/vehicles";
import { warrantySetting } from "@/lib/server/site-settings";
import { thankYouCoupon } from "@/lib/server/warranty";
import { indiaDay, isShop, OFFERS_NOTE, OLDEST_YEARS, period } from "@/lib/warranty/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMeta({
  title: "Register your Riderzpro product",
  description: "Bought a Riderzpro car cover, bike cover or accessory? Register it here, wherever you bought it, so warranty and fitting help are quick.",
  path: "/warranty",
});

const CARS = [...new Set(ALL_MODELS.map((m) => `${m.brand} ${m.name}`))].sort();

/** Where the QR code in a pack leads: /warranty?from=meesho. */
export default async function WarrantyPage({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  const { from } = await searchParams;
  const [{ coverMonths }, coupon] = await Promise.all([warrantySetting(), thankYouCoupon()]);
  return (
    <section className="section pt-24 md:pt-32">
      <div className="shell max-w-2xl">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Register your product" }]} />
        <p className="eyebrow mb-3">Warranty and help</p>
        <h1 className="display-2">REGISTER YOUR PRODUCT</h1>
        <p className="mt-4 text-sm leading-relaxed text-ash md:text-base">
          It takes a minute, wherever you bought it. We keep the purchase on record, so help with fitting or a claim is quick.
          {coverMonths ? ` Riderzpro car and bike covers have ${period(coverMonths)} of warranty from the day you bought them.` : ""}
        </p>
        <WarrantyForm from={isShop(from) ? from : null} cars={CARS} today={indiaDay()} oldest={indiaDay(new Date(), OLDEST_YEARS)} gift={coupon?.offer ?? null} />
        <p className="mt-6 text-xs leading-relaxed text-ash">
          Your warranty doesn&apos;t depend on registering or on agreeing to offers. {OFFERS_NOTE} See <Link href="/support/warranty" className="underline underline-offset-4 hover:text-accent">what the warranty covers</Link> and{" "}
          <Link href="/legal/privacy" className="underline underline-offset-4 hover:text-accent">how we use your details</Link>.
        </p>
      </div>
    </section>
  );
}
