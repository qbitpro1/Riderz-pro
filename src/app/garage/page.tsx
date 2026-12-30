import { STUDIO_SERVICES_LIVE } from "@/lib/data/studio";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/layout/PageHero";
import { BookingForm } from "@/components/garage/BookingForm";
import { InstallAreas } from "@/components/product/InstallAreas";
import { SectionHead } from "@/components/ui/Section";
import { Icon } from "@/components/ui/Icon";
import { pageMeta } from "@/lib/data/seo";

export const metadata: Metadata = pageMeta({
  title: STUDIO_SERVICES_LIVE ? "Installation: Ask Us — Riderzpro" : "How Installation Works — Riderzpro",
  description: `Installation can be added to products that offer it. ${STUDIO_SERVICES_LIVE ? "For anything else, tell us what your car needs and we call you back." : "Choose it on the product page, at the price shown there, and we call you to agree the place and the time."}`,
  path: "/garage",
});


export default async function GaragePage() {
  return (
    <>
      <PageHero
        eyebrow="Installation"
        title="Need it fitted?"
        blurb={`Installation can be added to products that offer it: look for the wrench.${STUDIO_SERVICES_LIVE ? " For anything else, tell us what your car needs and we call you to say what is possible." : ""}`}
        media="engineBay"
        actions={[STUDIO_SERVICES_LIVE ? { href: "#book", label: "Ask about installation", variant: "primary" } : { href: "/shop?install=1", label: "Products with installation", variant: "primary" }]}
      />

      <section className="section">
        <div className={`shell ${STUDIO_SERVICES_LIVE ? "grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-start" : "max-w-4xl"}`} id="book">
          <div>
            <SectionHead eyebrow="How it works" title="From product to fitted" />
            <ol className="grid gap-px overflow-hidden border border-tint/8 bg-tint/8">
              {[
                { name: "Look for the wrench", text: "Products that can be fitted for you show it, with the price of installation on their page." },
                { name: "Add it to your order", text: "Choose installation on the product page. It is a line of its own in the cart." },
                { name: "We call you", text: "We agree the place and the time with you, and check the part against your car first." },
              ].map((s, i) => (
                <li key={s.name} className="bg-void p-4">
                  <p className="flex items-center gap-2 font-display text-sm font-extrabold uppercase">
                    <span className="text-accent tnum">{i + 1}</span>
                    {s.name}
                  </p>
                  <p className="mt-1.5 text-xs text-ash">{s.text}</p>
                </li>
              ))}
            </ol>
            <InstallAreas className="mt-8" />
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/shop?install=1" className="btn btn-accent btn-sm">
                Products with installation
                <Icon name="arrow" size={14} />
              </Link>
            </div>
          </div>

          {STUDIO_SERVICES_LIVE && <BookingForm />}
        </div>
      </section>

    </>
  );
}
