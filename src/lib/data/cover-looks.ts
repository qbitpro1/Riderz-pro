import type { ShopItem } from "@/lib/catalog/types";

/** One cover on the home page's spotlight (components/home/CoverSpotlight): the shop's own card, with a see-through picture. */
export type CoverLook = { vehicle: "car" | "bike"; colour: string; title: string; image: string; swatch: string; href: string; price: number; mrp: number | null; from: boolean; models: number };

const PICTURES: Record<string, { image: string; swatch: string }> = {
  "car|Silver": { image: "car-silver", swatch: "#c9cdd3" },
  "car|Jungle Camo": { image: "car-camo", swatch: "conic-gradient(#5b5a2c 0 25%, #c8ad78 0 50%, #2c2a1d 0 75%, #7b4a24 0)" },
  "car|Black": { image: "car-black", swatch: "linear-gradient(135deg, #111 60%, #22d3d8 60%)" },
  "car|Grey": { image: "car-grey", swatch: "linear-gradient(135deg, #9a9a9f 60%, #8fef1a 60%)" },
  "bike|2-in-1 Black & Silver": { image: "bike-2in1", swatch: "linear-gradient(135deg, #111 50%, #d5d8dc 50%)" },
  "bike|Silver": { image: "bike-silver", swatch: "#d5d8dc" },
  "bike|Black": { image: "bike-black", swatch: "linear-gradient(135deg, #111 60%, #e11 60%)" },
};

/** The covers on sale that have a picture, car covers first. */
export function coverLooks(covers: ShopItem[]): CoverLook[] {
  return covers
    .flatMap((i) => {
      const vehicle = i.sub === "Bike covers" ? ("bike" as const) : ("car" as const);
      const p = i.family?.colour ? PICTURES[`${vehicle}|${i.family.colour}`] : undefined;
      if (!p || !i.family || i.price === null) return [];
      const colour = i.family.colour!;
      return [{ vehicle, colour, title: `${colour} ${vehicle} cover`, image: `/media/covers/${p.image}.webp`, swatch: p.swatch, href: i.href, price: i.price, mrp: i.mrp, from: i.priceFrom, models: i.family.cars }];
    })
    .sort((a, b) => Number(a.vehicle === "bike") - Number(b.vehicle === "bike"));
}
