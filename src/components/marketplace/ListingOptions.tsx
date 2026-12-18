import Link from "next/link";
import { rupees } from "@/lib/format";
import type { ListingOption } from "@/lib/server/marketplace";

type Dim = "colour" | "size" | "carName";
const DIMS: { key: Dim; label: string }[] = [
  { key: "colour", label: "Colour" },
  { key: "size", label: "Size" },
  { key: "carName", label: "Car model" },
];

/**
 * Colour, size and car-model pickers for one option of a seller's listing (VendorVariant). Every
 * option is its own product page, so a choice is a link: price, stock and photos are that option's.
 * A choice keeps the other picks where the listing has that combination, else goes to the closest.
 */
export function ListingOptions({ current, options }: { current: string; options: ListingOption[] }) {
  const me = options.find((o) => o.slug === current);
  if (!me || options.length < 2) return null;

  /** The option with `value` for `dim` that keeps the most of the current picks. */
  const target = (dim: Dim, value: string) => {
    const withValue = options.filter((o) => o[dim] === value);
    const score = (o: ListingOption) => DIMS.filter((d) => d.key !== dim && o[d.key] === me[d.key]).length + (o.buyable ? 0.5 : 0);
    return withValue.reduce((best, o) => (score(o) > score(best) ? o : best), withValue[0]);
  };
  const prices = new Set(options.map((o) => o.price));

  return (
    <div className="mt-6 space-y-5">
      {DIMS.map(({ key, label }) => {
        const values = [...new Set(options.map((o) => o[key]).filter((v): v is string => !!v))];
        if (values.length < 2) return null;
        return (
          <fieldset key={key}>
            <legend className="label">
              {label} <span className="ml-2 normal-case tracking-normal text-ash">{me[key] ?? "—"}</span>
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {values.map((v) => {
                const t = target(key, v);
                const on = me[key] === v;
                return (
                  <Link
                    key={v}
                    href={t.href}
                    scroll={false}
                    aria-current={on ? "true" : undefined}
                    className={`chip min-h-11 flex-col items-start px-4 py-1.5 text-sm ${on ? "chip-active" : ""} ${t.buyable ? "" : "opacity-60"}`}
                  >
                    <span className={t.buyable ? "" : "line-through"}>{v}</span>
                    {(prices.size > 1 || !t.buyable) && (
                      <span className="text-[11px] tnum opacity-80">{t.buyable ? rupees(t.price) : "Not available"}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
