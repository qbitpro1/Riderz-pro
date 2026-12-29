/** On a seller's order: the customer's UPI payment screenshot, which the Riderzpro team has approved. */
export function UpiProof({ upi, compact = false }: { upi: { imageUrl: string; reference: string | null }; compact?: boolean }) {
  return (
    <a href={upi.imageUrl} target="_blank" rel="noopener noreferrer" className="group inline-flex max-w-full items-center gap-3 text-left" aria-label="Open the payment screenshot in a new tab">
      {/* Private, behind the login: the image optimiser can't fetch it. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={upi.imageUrl} alt="Payment screenshot" loading="lazy" className={`shrink-0 rounded-sm border border-tint/15 bg-steel object-cover object-top ${compact ? "h-14 w-10" : "h-28 w-20"}`} />
      <span className="min-w-0 font-sans text-xs font-normal">
        <span className="block font-semibold text-accent">Paid by UPI</span>
        <span className="block text-ash underline underline-offset-4 group-hover:text-accent">View screenshot</span>
        {upi.reference && <span className="block break-all text-dim tnum">ID {upi.reference}</span>}
      </span>
    </a>
  );
}
