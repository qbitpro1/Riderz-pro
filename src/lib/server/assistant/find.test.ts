import { describe, expect, it, vi } from "vitest";
import { findArticle } from "@/lib/blog";
import type { FamilyMember, ShopItem } from "@/lib/catalog/types";
import type { AssistantMessage } from "@/lib/assistant/types";
import type { Bike } from "./find";

vi.mock("server-only", () => ({}));
const { describeFound, findProducts, GUIDES, readAsk, wordsFor } = await import("./find");

const member = (slug: string, price: number): FamilyMember => ({ slug, href: `/products/${slug}`, price, mrp: 2000, image: { kind: "none" }, buyable: true, availability: "in-stock" });
const item = (title: string, sub: string, price: number, over: Partial<ShopItem> = {}) =>
  ({ id: title, slug: title, href: "/x", title, sub, code: null, brandName: "Riderzpro", category: "interior", group: "", keywords: "", fitment: ["universal"], buyable: true, price, mrp: null, priceFrom: false, image: { kind: "none" }, badges: [], ...over }) as unknown as ShopItem;
const carCover = (colour: string, low: number, creta: number) =>
  item(`Riderzpro Car Body Cover — ${colour}`, "Car covers", low, {
    category: "covers-guards" as ShopItem["category"], group: "exterior", keywords: `car cover car body cover waterproof dustproof ${colour}`, fitment: ["creta", "swift"], priceFrom: true,
    family: { cars: 2, colours: 2, colour, byCar: { creta: member(`creta-${colour}`, creta), swift: member(`swift-${colour}`, low) } },
  });
const bikeCover = (colour: string) =>
  item(`Riderzpro Bike Cover — ${colour}`, "Bike covers", 399, {
    category: "covers-guards" as ShopItem["category"], group: "exterior", keywords: `bike cover scooter scooty two wheeler cover waterproof ${colour}`, fitment: [], family: { cars: 2, colours: 2, colour },
  });
const items = [
  carCover("Silver", 873, 999), carCover("Black", 873, 999), bikeCover("Silver"), bikeCover("Black"),
  item("Custom-Fit Leatherette Seat Covers", "Seat covers", 12900, { fitment: ["creta"] }), item("Autoform E-2", "Seat covers", 9960, { fitment: [] }),
  item("7D Luxury Floor Mats", "7D mats", 9200, { fitment: ["creta"] }), item("Autoform CARPET", "Foot mats", 2070, { fitment: [] }),
  item("Magnetic Window Sunshades", "Sunshades", 1299), item("6.5-Inch Coaxial Speaker", "Coaxial", 4400), item("Speaker Wire, 25ft", "Speaker Wire", 1760),
  item("Nappa Leather Steering Cover", "Steering covers", 899), item("Portable Air Compressor", "Air compressors", 16900), item("2-Inch Lift Kit", "Lift kits", 54900),
  item("Super Tweeter (Horn Tweeter)", "Tweeters", 4400),
];
const bikes: Bike[] = ["Honda Activa (6G / 110)", "Honda Activa 125", "Royal Enfield Classic 350"].map((name) => ({
  name, covers: ["Silver", "Black"].map((colour) => ({ familyName: "Riderzpro Bike Cover", colour, member: member(`${name}-${colour}`, 599) })),
}));
const shop = wordsFor(items, bikes);

function ask(...questions: string[]) {
  const history: AssistantMessage[] = [];
  let out = { ask: readAsk([{ role: "user", content: questions[0]! }], null, shop, bikes), titles: [] as string[], prices: [] as (number | null)[], text: "" };
  for (const q of questions) {
    history.push({ role: "user", content: q });
    const a = readAsk(history, null, shop, bikes);
    const shown = history.flatMap((m) => m.products ?? []);
    const f = findProducts(items, a, shop, shown, 6);
    out = { ask: a, titles: f.items.map((i) => i.title), prices: f.items.map((i) => i.price), text: f.items.length ? describeFound(a, f, shop) : "" };
    history.push({ role: "assistant", content: "", products: f.items.map((i) => i.id) });
  }
  return out;
}

describe("Ask AI's search", () => {
  it("gives a car's own cover at its own price, and no bike cover", () => {
    const r = ask("car cover for creta");
    expect(r.titles).toEqual(["Riderzpro Car Body Cover for Creta — Silver", "Riderzpro Car Body Cover for Creta — Black"]);
    expect(r.prices).toEqual([999, 999]);
  });

  it("puts typing mistakes right and says so", () => {
    for (const q of ["silvr cover for cretta", "silver carcover cretta", "creta ke liye silver kavar cover"]) expect(ask(q).titles, q).toEqual(["Riderzpro Car Body Cover for Creta — Silver"]);
    expect(ask("silvr cover for cretta").text).toContain("silver cover for creta");
    expect(ask("retrun policy").ask.topic).toBe("returns");
    expect(ask("cancle my order").ask.topic).toBe("cancel");
  });

  it("knows bikes and scooters by name", () => {
    const r = ask("actva cover in black");
    expect(r.titles).toEqual(["Riderzpro Bike Cover for Honda Activa (6G / 110) — Black"]);
    expect(r.prices).toEqual([599]);
    expect(r.text).toContain("Honda Activa 125");
    expect(ask("royal enfield classic 350 ka cover").titles[0]).toContain("Classic 350");
    expect(ask("mobile holder for bike").text).toContain("only have covers");
  });

  it("reads whole sentences", () => {
    expect(ask("i park my car outside under a tree, which cover should i buy").titles.every((t) => t.includes("Car Body Cover"))).toBe(true);
    expect(ask("will this cover scratch my paint").ask.guide).toBe("does-car-cover-scratch-paint");
    expect(ask("my car gets very hot in the sun").titles).toEqual(["Magnetic Window Sunshades"]);
    expect(ask("difference between 7D and 9D mats").titles).toContain("7D Luxury Floor Mats");
  });

  it("shows the thing itself, not what only mentions it", () => {
    expect(ask("cheapest speakers").titles).toEqual(["6.5-Inch Coaxial Speaker"]);
    expect(ask("car horn").titles).toEqual([]);
    expect(ask("puncture kit").titles).toEqual(["Portable Air Compressor"]);
    expect(ask("helmet").titles).toEqual([]);
  });

  it("keeps to the budget, or says the closest price", () => {
    expect(ask("floor mats under 5000").titles).toEqual(["Autoform CARPET"]);
    expect(ask("seat cover for creta under 3000").text).toContain("The closest is ₹9,960");
  });

  it("follows the conversation", () => {
    expect(ask("car cover for creta", "in black").titles).toEqual(["Riderzpro Car Body Cover for Creta — Black"]);
    expect(ask("floor mats", "for creta", "under 5000").titles).toEqual(["Autoform CARPET"]);
    expect(ask("activa cover", "what about classic 350").titles[0]).toContain("Classic 350");
  });

  it("only links guides that exist", () => {
    for (const slug of [...GUIDES.map(([, s]) => s), "bike-cover-size-guide", "how-to-choose-car-cover-india"]) expect(findArticle(slug), slug).toBeTruthy();
  });
});
