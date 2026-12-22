import type { ProductDetail } from "@contract";
import { choicesFor, firstChoices, priced, type Variant } from "./choose";

const v = (slug: string, colour: string, car: string, over: Partial<Variant> = {}): Variant => ({ slug, seller: null, colour, size: null, car, price: 1000, mrp: null, buyable: true, current: false, ...over });
const variants = [v("grey-creta", "Grey", "Creta", { current: true }), v("black-swift", "Black", "Swift"), v("black-creta", "Black", "Creta"), v("grey-swift", "Grey", "Swift")];

describe("choicesFor", () => {
  it("another colour keeps the car, and another car keeps the colour", () => {
    expect(choicesFor(variants, "colour").map((x) => [x.label, x.to.slug, x.on])).toEqual([["Grey", "grey-creta", true], ["Black", "black-creta", false]]);
    expect(choicesFor(variants, "car").find((x) => x.label === "Swift")!.to.slug).toBe("grey-swift");
  });
  it("offers nothing where there is nothing to choose", () => {
    expect(choicesFor(variants, "size")).toEqual([]);
    expect(choicesFor(variants.slice(0, 1), "colour")).toEqual([]);
  });
});

const options: ProductDetail["options"] = [
  { id: "rows", name: "Rows", values: [{ id: "2", label: "2 rows", priceDelta: 0, mrpDelta: 0, available: false }, { id: "3", label: "3 rows", priceDelta: 500, mrpDelta: 700, available: true }] },
];

describe("priced", () => {
  const p = { price: 4000, mrp: 6000, buyable: true, options };
  it("starts with the first choice that can be bought, and adds what it costs", () => {
    const first = firstChoices(options);
    expect(first).toEqual({ rows: "3" });
    expect(priced(p, first)).toEqual({ price: 4500, mrp: 6700, buyable: true, label: "3 rows" });
  });
  it("can't be bought with a choice that isn't available, or without a choice", () => {
    expect(priced(p, { rows: "2" }).buyable).toBe(false);
    expect(priced(p, {}).buyable).toBe(false);
  });
});
