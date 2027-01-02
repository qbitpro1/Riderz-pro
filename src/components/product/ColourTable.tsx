import Image from "next/image";
import Link from "next/link";
import { rupees } from "@/lib/format";
import { bySize, modelTitle } from "@/lib/catalog/family";
import { productHref, type ProductDetail } from "@/lib/store/types";

/** Every colour of a cover for one car, side by side, with what differs between them (straps or elastic, price, stock). */
export function ColourTable({ members, current }: { members: ProductDetail[]; current: string }) {
  // Said once below the list when every colour has it, else beside the colour.
  const shared = new Set(members[0].highlights.filter((h) => members.every((m) => m.highlights.includes(h))));
  return (
    <section aria-labelledby="colours">
      <h2 id="colours" className="font-display text-lg font-bold">{modelTitle(members[0].variant!)}: compare {members.length} {bySize(members[0].variant!.familyName) ? "light colours" : "colours"}</h2>
      <ul className="mt-3 divide-y divide-tint/10 border-y border-tint/10">
        {members.map((m) => {
          const img = m.images.find((i) => i.kind === "remote");
          const own = m.highlights.filter((h) => !shared.has(h));
          return (
            <li key={m.slug} className="flex items-center gap-4 py-3">
              <div className="relative h-16 w-16 shrink-0 overflow-hidden bg-[#f3f4f5]">
                {img?.kind === "remote" && <Image src={img.src} alt="" fill sizes="64px" className="object-contain p-1" />}
              </div>
              <div className="min-w-0 flex-1">
                {m.slug === current ? (
                  <p className="text-sm font-semibold">{m.variant!.colour} <span className="font-normal text-dim">(this one)</span></p>
                ) : (
                  <Link href={productHref(m.slug)} className="inline-flex min-h-8 items-center text-sm font-semibold underline underline-offset-4 hover:text-accent">{m.variant!.colour}</Link>
                )}
                {own.length > 0 && <p className="text-xs leading-relaxed text-ash">{own.join(". ")}</p>}
              </div>
              <p className="shrink-0 text-right text-sm font-bold tnum">
                {m.price !== null ? rupees(m.price) : "Price on request"}
                {m.availability === "out-of-stock" && <span className="block text-xs font-normal text-danger">Out of stock</span>}
                {m.availability === "coming-soon" && <span className="block text-xs font-normal text-dim">Coming soon</span>}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
