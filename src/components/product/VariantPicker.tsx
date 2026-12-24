import Link from "next/link";
import { vehicleWord } from "@/lib/catalog/family";
import { rupees } from "@/lib/format";
import { productHref, type ProductDetail } from "@/lib/store/types";

/**
 * The car-model and colour pickers of a listing family (see `ProductVariant`), the way a marketplace
 * listing lets the shopper switch between the cars and colours of one product. Every choice is a
 * member product with its own page, so a choice is a link: the price, stock and photos on the page
 * are that member's own.
 */
export function VariantPicker({ detail, members }: { detail: ProductDetail; members: ProductDetail[] }) {
  const me = detail.variant;
  if (!me || members.length < 2) return null;

  const colours = [...new Set(members.map((m) => m.variant?.colour).filter((c): c is string => !!c))];
  const sameColour = members.filter((m) => (m.variant?.colour ?? null) === me.colour);
  const cars: { car: string; member: ProductDetail }[] = [];
  for (const m of sameColour) {
    const car = m.variant?.car;
    if (car && !cars.some((c) => c.car === car)) cars.push({ car, member: m });
  }

  /** The member with this colour for the same car, else the first one with this colour. */
  const colourTarget = (colour: string) =>
    members.find((m) => m.variant?.colour === colour && m.variant?.car === me.car) ?? members.find((m) => m.variant?.colour === colour)!;

  return (
    <div className="mt-6 space-y-5">
      {colours.length > 1 && (
        <fieldset>
          <legend className="label">
            Colour <span className="ml-2 normal-case tracking-normal text-ash">{me.colour}</span>
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {colours.map((c) => {
              const on = c === me.colour;
              const target = colourTarget(c);
              return (
                <Link
                  key={c}
                  href={productHref(target.slug)}
                  scroll={false}
                  aria-current={on ? "true" : undefined}
                  className={`chip min-h-11 px-4 text-sm ${on ? "chip-active" : ""}`}
                >
                  {c}
                </Link>
              );
            })}
          </div>
        </fieldset>
      )}

      {cars.length > 1 && (
        <fieldset>
          <legend className="label">
            {vehicleWord(me.familyName) === "bike" ? "Bike model" : "Car model"} <span className="ml-2 normal-case tracking-normal text-ash">{me.car}</span>
          </legend>
          <ul className="mt-2 grid max-h-[26rem] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
            {cars.map(({ car, member }) => {
              const on = member.slug === detail.slug;
              const out = member.availability === "out-of-stock";
              return (
                <li key={member.slug}>
                  <Link
                    href={productHref(member.slug)}
                    scroll={false}
                    aria-current={on ? "true" : undefined}
                    className={`flex h-full flex-col border p-2.5 text-left transition-colors ${
                      on ? "border-accent bg-accent/10" : "border-tint/15 hover:border-tint/40"
                    }`}
                  >
                    <span className="line-clamp-2 text-sm font-semibold leading-snug">{car}</span>
                    <span className="mt-1.5 text-sm font-bold tnum">{member.price !== null ? rupees(member.price) : "Price on request"}</span>
                    {member.mrp !== null && member.price !== null && member.mrp > member.price && (
                      <span className="text-xs text-dim line-through tnum">{rupees(member.mrp)}</span>
                    )}
                    {out && <span className="mt-0.5 text-[11px] text-danger">Out of stock</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}
    </div>
  );
}
