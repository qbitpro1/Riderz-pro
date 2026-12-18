"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiFailure } from "@/lib/vendor/client";

/**
 * The owner's "Covers only" switch for sellers' products on the website
 * (PUT /api/admin/settings/seller-covers-only). Others on the team see the current choice only.
 */
export function CoversOnlySwitch({
  coversOnly,
  updatedAt,
  updatedBy,
  canChange,
}: {
  coversOnly: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  canChange: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async (next: boolean) => {
    if (next === coversOnly || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api("/api/admin/settings/seller-covers-only", { method: "PUT", body: { coversOnly: next } });
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : "Couldn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const option = (value: boolean, label: string) => (
    <button
      type="button"
      aria-pressed={coversOnly === value}
      disabled={!canChange || busy}
      onClick={() => void choose(value)}
      className={`chip ${coversOnly === value ? "chip-active" : ""} ${!canChange ? "cursor-default" : ""}`}
    >
      {label}
    </button>
  );

  return (
    <section aria-labelledby="covers-only-title" className="card mt-6 max-w-2xl p-5">
      <p id="covers-only-title" className="eyebrow">Sellers&apos; products on the website</p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="What sellers may sell on the website">
        {option(true, "Covers only")}
        {option(false, "All products")}
      </div>
      <p className="mt-3 text-sm text-ash" role="status">
        {coversOnly
          ? "Only car and bike covers can be bought. Every other seller product shows “Coming soon”."
          : "Every approved seller product in stock can be bought."}{" "}
        Offline Store screens are not affected.
      </p>
      {updatedAt && (
        <p className="mt-1 text-xs text-dim">
          Last changed {new Date(updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
          {updatedBy ? ` by ${updatedBy}` : ""}.
        </p>
      )}
      {!canChange && <p className="mt-1 text-xs text-dim">Only the owner can change this.</p>}
      {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
    </section>
  );
}
