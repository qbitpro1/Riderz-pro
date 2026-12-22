import type { Cart, Customer } from "@contract";
import { api, ApiFailure } from "@/api/client";
import { useCart, type SavedLine } from "@/stores/cart";
import { useSession } from "@/stores/session";
import { syncCart } from "./sync";

jest.mock("@/lib/storage", () => ({ readSaved: () => null, save: () => {} }));
jest.mock("@/platform/vault", () => ({ readSecret: () => null, keepSecret: () => {} }));
jest.mock("@/api/client", () => ({ ...jest.requireActual("@/api/client"), api: jest.fn() }));

const line = (id: string, qty: number): SavedLine => ({ id, slug: id, seller: null, title: id, variant: null, image: null, price: 100, qty, install: false });
const wire = (lines: { id: string; qty: number }[]) => ({ cart: { lines: lines.map((l) => ({ ...l, slug: l.id, seller: null, title: l.id, variant: null, image: null, price: 100, mrp: null, install: null, state: "ok", left: null })) } as unknown as Cart });

/** A small account on a pretend server. */
let account: { id: string; qty: number }[];
let down: boolean;
beforeEach(() => {
  down = false;
  (api as jest.Mock).mockImplementation(async (path: string, o?: { method?: string; body?: { lines: { id: string; qty: number }[] } }) => {
    if (down) throw new ApiFailure("offline", "offline");
    if (path === "/me/cart" && o?.method === "PUT") account = o.body!.lines;
    if (path === "/me/cart") return wire(account);
    return { products: [] };
  });
  useSession.getState().end();
});
const signIn = () => useSession.getState().begin({ token: "t", customer: { id: "c", car: null } as Customer });
const phone = () => useCart.getState().lines.map((l) => [l.id, l.qty]);

it("signing in keeps the phone's cart when the account's is empty, even one saved by an older app", async () => {
  account = [];
  useCart.setState({ lines: [line("a", 2)], unsaved: false });
  signIn();
  await syncCart();
  expect(phone()).toEqual([["a", 2]]);
  expect(account).toEqual([{ id: "a", qty: 2 }]);
});

it("signing in keeps the website's cart too", async () => {
  account = [{ id: "web", qty: 1 }];
  useCart.setState({ lines: [line("a", 2)], unsaved: true });
  signIn();
  await syncCart();
  expect(phone()).toEqual([["web", 1], ["a", 2]]);
  expect(account.map((l) => l.id)).toEqual(["web", "a"]);
});

it("no connection while signing in loses nothing: the carts are joined the next time", async () => {
  account = [{ id: "web", qty: 1 }];
  useCart.setState({ lines: [line("a", 2)], unsaved: true });
  signIn();
  down = true;
  await syncCart();
  expect(phone()).toEqual([["a", 2]]);
  down = false;
  await syncCart();
  expect(phone()).toEqual([["web", 1], ["a", 2]]);
});

it("afterwards, a change on the website shows here, and one here goes there", async () => {
  account = [];
  useCart.setState({ lines: [line("a", 1)], unsaved: true });
  signIn();
  await syncCart();
  account = [{ id: "a", qty: 4 }];
  await syncCart();
  expect(phone()).toEqual([["a", 4]]);
  useCart.getState().remove("a");
  await syncCart();
  expect(account).toEqual([]);
});
