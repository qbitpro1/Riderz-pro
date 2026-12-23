import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { FILE_CATALOG } = await import("../file-source");
const { searchItems, suggestionsFor } = await import("../car-search");

/** What shoppers type, over the whole catalogue: the first product must be of this kind, and there must be at least `n`. */
const find = (q: string) => searchItems(FILE_CATALOG, q);
const CASES: [q: string, first: RegExp, n?: number][] = [
  ["car cover", /body cover/i],
  ["body cover for swift", /body cover/i],
  ["floormat", /mat|carpet|spike|care/i, 8],
  ["floor mats", /floor mats/i, 8],
  ["foot mat", /mat|carpet|spike|care/i, 8],
  ["7d mats", /7D/, 2],
  ["9d floor mats", /9D/],
  ["seat covr", /seat cover|autoform/i, 20],
  ["seatcover creta", /seat cover|autoform/i],
  ["headlight", /headlamp/i],
  ["head lights", /headlamp/i],
  ["fog light", /fog lamp/i],
  ["led bulb", /LED/],
  ["SPL4200", /4200 Watts/],
  ["spl 4200", /4200 Watts/],
  ["recoil spl4200", /4200 Watts/],
  ["4 channel amplifier", /4-channel/i, 5],
  ["4ch amp", /4-channel/i, 5],
  ["6.5 speaker", /6\.5/, 8],
  ["6.5 inch midrange", /6\.5/, 2],
  ["6x9", /6\s?x\s?9/i, 2],
  ["12 inch subwofer", /12-inch|12"/i, 2],
  ["dashcam", /BPM 110|dash/i],
  ["parking camera", /BC DH05|camera/i],
  ["android player", /android|LOS ANGELES|SAN/i, 3],
  ["car stereo", /android|head unit|LOS ANGELES|SAN/i, 3],
  ["mobile holder", /mobile holder|mount/i],
  ["tyre inflator", /compressor/i],
  ["sound proofing", /deadening|damp/i, 2],
  ["xuv 700 mats", /mat/i],
  ["wagonr seat covers", /seat cover|autoform/i],
  ["fortunar lift kit", /lift kit/i],
  ["bmw ambient lighting", /ambient/i],
  ["blaupunkt amplifier", /blaupunkt/i, 5],
  ["roof carrier", /roof rack/i],
  ["running board", /side steps/i],
  ["rain guard", /door visor/i],
  ["car perfume", /purifier|odour/i],
  ["silencer", /exhaust/i],
  ["steering wheel cover", /steering cover|leather/i],
  ["rca cable", /rca/i, 8],
];

describe("searches over the real catalogue", () => {
  it.each(CASES)("%s", (q, first, n = 1) => {
    const { items } = find(q);
    expect(items.length).toBeGreaterThanOrEqual(n);
    expect(`${items[0]!.title} ${items[0]!.sub}`).toMatch(first);
  });

  it("gives a car's own parts for a car, spelled wrong too, and says how it was read", () => {
    expect(find("thar accessories")).toMatchObject({ car: "thar", corrected: null });
    expect(find("cretta accessories")).toMatchObject({ car: "creta", corrected: "creta accessories" });
    expect(find("maruti suzuki swift").car).toBe("swift");
    expect(find("creta 2021 floor mats").items.every((i) => i.fitment.includes("creta") || i.fitment.includes("universal") || /creta/i.test(i.keywords))).toBe(true);
  });

  it("reads a price", () => {
    const { items } = find("seat cover under 5,000");
    expect(items.every((i) => i.buyable && i.price! <= 5000)).toBe(true);
    expect(find("speakers under 10k").items.length).toBeGreaterThan(0);
  });

  it("has nothing for what we don't sell, and says what comes closest", () => {
    // No bike cover in this catalogue: never answered with a car's.
    expect(find("bike cover").items).toEqual([]);
    expect(find("purple elephant").items).toEqual([]);
    const lamp = find("H4 bulb");
    expect(lamp.items).toEqual([]);
    expect(lamp.close[0]!.title).toMatch(/LED/);
  });

  it("puts what can be bought first when it matches as well", () => {
    for (const q of ["subwoofer", "amplifier", "seat cover", "speaker"]) {
      const top = find(q).items.slice(0, 5);
      expect(top.every((i) => i.buyable), q).toBe(true);
    }
  });

  it("suggests only searches that lead to something for sale", () => {
    const now = suggestionsFor(FILE_CATALOG);
    expect(now).toContain("Car cover");
    expect(now).not.toContain("Bike cover");
    const bike = { ...FILE_CATALOG[0]!, id: "x", title: "Waterproof Bike Cover", sub: "Bike covers" };
    expect(suggestionsFor([...FILE_CATALOG, bike])).toContain("Bike cover");
    expect(suggestionsFor([...FILE_CATALOG, { ...bike, buyable: false }])).not.toContain("Bike cover");
  });

  it("is quick enough to run on every key press", () => {
    find("warm up");
    const t = performance.now();
    for (const [q] of CASES) find(q);
    expect((performance.now() - t) / CASES.length).toBeLessThan(30);
  });
});
