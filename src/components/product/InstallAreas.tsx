import { INSTALL_AREAS } from "@/lib/store/install";

/** Where Riderzpro installs today: each state with its cities (home page, How installation works). */
export function InstallAreas({ className = "" }: { className?: string }) {
  return (
    <div className={className}>
      <p className="text-sm font-semibold">Installation available in</p>
      <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {INSTALL_AREAS.map((a) => (
          <div key={a.state} className="border-t border-tint/10 pt-2">
            <dt className="font-semibold">{a.state}</dt>
            <dd className="text-ash">{a.cities.join(", ")}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm font-semibold text-accent">Coming to more cities soon.</p>
    </div>
  );
}
