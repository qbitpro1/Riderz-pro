import type { ProductCard } from "@contract";
import { readSaved } from "@/lib/storage";
import { countOf, lineFromCard, lineId, MAX_LINES, roughTotal, toRequest, useCart } from "./cart";
import { flushSaved } from "./saved";
import { useShopper } from "./shopper";

const mockFiles = new Map<string, string>();
jest.mock("@/lib/storage", () => ({ readSaved: (n: string) => mockFiles.get(n) ?? null, save: (n: string, t: string) => void mockFiles.set(n, t) }));

const card = (slug: string, over: Partial<ProductCard> = {}): ProductCard => ({
  slug, seller: null, lineId: slug, title: slug, brand: "Riderzpro", price: 500, mrp: null, from: false, image: null, buyable: true, note: null, hasOptions: false, fits: false, rating: null, ...over,
});
const cart = () => useCart.getState();
beforeEach(() => useCart.setState({ lines: [] }));

describe("cart", () => {
  it("adds, changes and removes a line", () => {
    cart().setQty(lineFromCard(card("a")), 1);
    cart().setQty(lineFromCard(card("b", { price: 100 })), 2);
    cart().setQty(lineFromCard(card("a")), 3);
    expect(cart().lines.map((l) => [l.id, l.qty])).toEqual([["a", 3], ["b", 2]]);
    expect(countOf(cart().lines)).toBe(5);
    expect(roughTotal(cart().lines)).toBe(1700);
    cart().setQty(lineFromCard(card("a")), 0);
    expect(cart().lines.map((l) => l.id)).toEqual(["b"]);
  });
  it("undo puts a removed line back in its place", () => {
    ["a", "b", "c"].forEach((s) => cart().setQty(lineFromCard(card(s)), 1));
    const b = cart().lines[1]!;
    cart().remove("b");
    cart().restore(b, 1);
    expect(cart().lines.map((l) => l.id)).toEqual(["a", "b", "c"]);
  });
  it("says so when it is full, and never goes past 99 of one", () => {
    for (let i = 0; i < MAX_LINES; i++) expect(cart().setQty(lineFromCard(card(`p${i}`)), 1)).toBe(true);
    expect(cart().setQty(lineFromCard(card("one-more")), 1)).toBe(false);
    cart().setQty(lineFromCard(card("p0")), 500);
    expect(cart().lines[0]!.qty).toBe(99);
  });
  it("is written to the phone when the app is left", () => {
    cart().setQty(lineFromCard(card("a")), 2);
    flushSaved();
    expect(JSON.parse(readSaved("cart")!).state.lines[0]).toMatchObject({ id: "a", qty: 2 });
  });
  it("sends the server only what it needs", () => {
    cart().setQty(lineFromCard(card("a")), 2);
    expect(toRequest(cart().lines)).toEqual([{ id: "a", qty: 2 }]);
  });
  it("names lines as the website does", () => {
    expect(lineId("seat", {})).toBe("seat");
    expect(lineId("seat", { rows: "3", colour: "black" })).toBe("seat?colour=black&rows=3");
  });
});

describe("shopper", () => {
  it("keeps the last products seen, each once", () => {
    ["a", "b", "a"].forEach((s) => useShopper.getState().saw(card(s)));
    expect(useShopper.getState().recent.map((p) => p.slug)).toEqual(["a", "b"]);
  });
  it("tells a seller's product from ours with the same name", () => {
    const theirs = card("a", { seller: { slug: "shop", name: "Shop" } });
    expect(useShopper.getState().toggleWish(card("a"))).toBe(true);
    expect(useShopper.getState().toggleWish(theirs)).toBe(true);
    expect(useShopper.getState().toggleWish(card("a"))).toBe(false);
    expect(useShopper.getState().wishes).toEqual([theirs]);
  });
  it("remembers a search once, and nothing too short", () => {
    ["Thar mats", "x", " thar  mats "].forEach((q) => useShopper.getState().searched(q));
    expect(useShopper.getState().searches).toEqual(["thar mats"]);
  });
});
