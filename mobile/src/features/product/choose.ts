import type { ProductDetail } from "@contract";

export type Variant = ProductDetail["variants"][number];
type Side = "colour" | "size" | "car";

/** What can be chosen on one side ("Black", "Grey"), each with the variant a tap leads to. */
export function choicesFor(variants: Variant[], side: Side): { label: string; to: Variant; on: boolean }[] {
  const now = variants.find((v) => v.current);
  const labels = [...new Set(variants.flatMap((v) => v[side] ?? []))];
  if (labels.length < 2) return [];
  const others = (["colour", "size", "car"] as const).filter((s) => s !== side);
  return labels.map((label) => {
    const with_ = variants.filter((v) => v[side] === label);
    // Keep the other choices as they are where that exists: another colour of the same car's cover.
    const kept = (v: Variant) => others.filter((s) => v[s] === now?.[s]).length;
    const to = with_.reduce((best, v) => (kept(v) > kept(best) || (kept(v) === kept(best) && v.buyable && !best.buyable) ? v : best));
    return { label, to, on: now?.[side] === label };
  });
}

/** The first choice of each option that can be bought, to start with. */
export const firstChoices = (options: ProductDetail["options"]): Record<string, string> =>
  Object.fromEntries(options.flatMap((o) => { const v = o.values.find((x) => x.available) ?? o.values[0]; return v ? [[o.id, v.id]] : []; }));

/** Price, MRP and whether it can be bought with these choices. */
export function priced(p: Pick<ProductDetail, "price" | "mrp" | "buyable" | "options">, choices: Record<string, string>) {
  const picked = p.options.map((o) => o.values.find((v) => v.id === choices[o.id]));
  const add = (of: "priceDelta" | "mrpDelta") => picked.reduce((n, v) => n + (v?.[of] ?? 0), 0);
  return {
    price: p.price === null ? null : p.price + add("priceDelta"),
    mrp: p.mrp === null ? null : p.mrp + add("mrpDelta"),
    buyable: p.buyable && p.price !== null && picked.every((v) => v?.available),
    label: picked.flatMap((v) => (v ? [v.label] : [])).join(" · ") || null,
  };
}

/** What a listing is made for, going by its name: "Bike Cover for Honda Shine" → "bike". */
export const vehicleOf = (p: Pick<ProductDetail, "title">): "bike" | "car" => (/\b(bike|scooter|scooty)s?\b/i.test(p.title) ? "bike" : "car");
