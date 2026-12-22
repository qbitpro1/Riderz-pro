import type { Cart } from "@contract";
import { checkAddress } from "@/features/checkout/addressForm";
import type { SavedLine } from "@/stores/cart";
import { identify, passwordProblem } from "./identify";
import { fromServer, mergeCarts } from "./sync";

jest.mock("@/lib/storage", () => ({ readSaved: () => null, save: () => {} }));
jest.mock("@/platform/vault", () => ({ readSecret: () => null, keepSecret: () => {} }));

const line = (id: string, qty: number, over: Partial<SavedLine> = {}): SavedLine => ({ id, slug: id, seller: null, title: id, variant: null, image: null, price: 100, qty, install: false, ...over });

describe("identify", () => {
  it.each([["98765 43210"], ["+91 9876543210"], ["09876543210"], ["919876543210"]])("reads %s as a mobile", (t) => expect(identify(t)).toEqual({ channel: "mobile", value: "9876543210" }));
  it("reads an email, and refuses the rest", () => {
    expect(identify(" A.B@Example.com ")).toEqual({ channel: "email", value: "a.b@example.com" });
    for (const t of ["", "12345", "1234567890", "a@b", "name"]) expect(identify(t)).toBeNull();
  });
  it("asks for the password the server wants", () => {
    expect(passwordProblem("short1")).toMatch(/8/);
    expect(passwordProblem("longenough")).toMatch(/numbers/);
    expect(passwordProblem("long-enough-1")).toBeNull();
  });
});

describe("carts", () => {
  it("merge keeps everything, with the larger number", () => {
    expect(mergeCarts([line("a", 1), line("b", 5)], [line("b", 2), line("c", 1)]).map((l) => [l.id, l.qty])).toEqual([["a", 1], ["b", 5], ["c", 1]]);
  });
  it("a product no longer sold keeps its name", () => {
    const cart = { lines: [{ id: "a", slug: "a", seller: null, title: "No longer sold", variant: null, image: null, price: null, mrp: null, qty: 1, install: null, state: "gone", left: null }] } as unknown as Cart;
    expect(fromServer(cart, [line("a", 1, { title: "Body cover" })])[0]).toMatchObject({ title: "Body cover", price: 100 });
  });
});

it("an address is checked before it is sent", () => {
  const ok = { label: "Home", name: "Asha", mobile: "9876543210", address: "12 MG Road", city: "Bengaluru", state: "Karnataka", pincode: "560038", isDefault: true };
  expect(checkAddress(ok)).toEqual({});
  expect(Object.keys(checkAddress({ ...ok, mobile: "123", pincode: "012345", state: "", name: " " })).sort()).toEqual(["mobile", "name", "pincode", "state"]);
});
