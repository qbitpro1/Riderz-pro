import Link from "next/link";

/** Enough copies that one half is wider than any screen: the line moves by half and starts again unseen. */
const COPIES = 8;

/**
 * The moving line at the top of the home page: what a new customer gets off, and the code. It stands still
 * while a mouse or the keyboard is on it, and when less motion is asked for (globals.css).
 */
export function FirstOrderBanner({ offer, code }: { offer: string; code: string }) {
  return (
    <div className="bg-void pt-14 md:pt-[68px]">
      <div className="offer-line flex h-11 items-center overflow-hidden bg-accent text-on-accent">
        <Link href="/offers" className="flex h-full items-center" aria-label={`${offer} your first order with code ${code}. See the offer.`}>
          <span aria-hidden className="offer-line-track flex w-max items-center">
            {Array.from({ length: COPIES }, (_, i) => (
              <span key={i} className="flex shrink-0 items-center whitespace-nowrap font-display text-xs font-extrabold uppercase tracking-[0.1em] md:text-sm">
                <span className="px-5">{offer} your first order</span>
                <span className="rounded-[2px] border border-dashed border-current px-2 py-0.5">Use code {code}</span>
                <span className="px-5">On Riderzpro products</span>
                <span>◆</span>
              </span>
            ))}
          </span>
        </Link>
      </div>
    </div>
  );
}
