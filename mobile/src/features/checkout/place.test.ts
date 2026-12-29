import { api, ApiFailure } from "@/api/client";
import { payWithRazorpay } from "@/lib/razorpay";
import { useCart } from "@/stores/cart";
import { useCheckout, type OrderBody } from "@/stores/checkout";
import { checkWaitingUpi, placeOrder, upiSent } from "./place";

jest.mock("@/lib/storage", () => ({ readSaved: () => null, save: () => {} }));
jest.mock("@/platform/vault", () => ({ readSecret: () => null, keepSecret: () => {} }));
jest.mock("@/api/client", () => ({ ...jest.requireActual("@/api/client"), api: jest.fn() }));
jest.mock("@/lib/razorpay", () => ({ payWithRazorpay: jest.fn() }));

const call = api as jest.Mock;
const razorpay = payWithRazorpay as jest.Mock;
const who = { name: "A", mobile: "9876543210" };
const body = (over: Partial<OrderBody> = {}): OrderBody => ({ customer: { ...who, address: "1 MG Road", city: "Bengaluru", state: "Karnataka", pincode: "560038" }, lines: [{ id: "a", qty: 1, install: false }], paymentMethod: "cod", expectedTotal: 500, ...over });
const offline = () => new ApiFailure("offline", "Check your connection");
const refused = (code: string) => new ApiFailure("refused", code, 409, code);
const start = { keyId: "rzp_test_x", razorpayOrderId: "order_1", amountPaise: 50000, currency: "INR", timeoutSeconds: 900 };
const proof = { razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "s" };
const keys = () => call.mock.calls.filter(([p, o]) => p === "/orders" && o.method === "POST").map(([, o]) => o.once);
const attempt = () => useCheckout.getState().attempt;
const inCart = () => useCart.getState().lines.length;

beforeEach(() => {
  call.mockReset();
  razorpay.mockReset();
  useCheckout.setState({ attempt: null, coupon: "SAVE" });
  useCart.setState({ lines: [{ id: "a", slug: "a", seller: null, title: "A", variant: null, image: null, price: 500, qty: 1, install: false }] });
});

/** Answers by path, in order. */
const answers = (list: Record<string, unknown[]>) =>
  call.mockImplementation(async (path: string, o?: { method?: string }) => {
    const next = list[`${o?.method ?? "GET"} ${path}`]?.shift();
    if (next === undefined) throw new Error(`unexpected ${o?.method ?? "GET"} ${path}`);
    if (next instanceof Error) throw next;
    return next;
  });
const cod = { order: { number: "RZP-AAAAAA", total: 500 }, payment: null, paid: false, repeated: false };
const online = { order: { number: "RZP-BBBBBB", total: 500 }, payment: start, paid: false, repeated: false };
const order = (status: string) => ({ order: { payment: { status } } });

it("cash: places the order, then empties the cart and forgets the key", async () => {
  answers({ "POST /orders": [cod] });
  await expect(placeOrder(body(), "c1", who)).resolves.toEqual({ state: "placed", number: "RZP-AAAAAA", total: 500, paid: false, upi: false });
  expect([attempt(), inCart(), useCheckout.getState().coupon]).toEqual([null, 0, null]);
});

const upi = { order: { number: "RZP-CCCCCC", total: 2499 }, payment: null, paid: false, repeated: false, upi: true };
const byUpi = (over: Partial<OrderBody> = {}) => placeOrder(body({ paymentMethod: "upi", ...over }), "c1", who);

it("by UPI: the cart stays until the screenshot is sent, and pressing again is the same order", async () => {
  answers({ "POST /orders": [offline(), { ...upi, repeated: true }, { ...upi, repeated: true }] });
  expect((await byUpi()).state).toBe("unknown");
  const placed = { state: "placed", number: "RZP-CCCCCC", total: 2499, paid: false, upi: true };
  await expect(byUpi()).resolves.toEqual(placed);
  expect([attempt()?.upi, inCart()]).toEqual([{ number: "RZP-CCCCCC", total: 2499, lines: [{ id: "a", qty: 1 }] }, 1]);
  await expect(byUpi()).resolves.toEqual(placed);
  expect(new Set(keys()).size).toBe(1);

  // Two more of it and another product were added meanwhile: those stay.
  const a = useCart.getState().lines[0]!;
  useCart.setState({ lines: [{ ...a, qty: 3 }, { ...a, id: "b" }] });
  upiSent("RZP-OTHER1");
  expect(attempt()).not.toBeNull();
  upiSent("RZP-CCCCCC");
  expect(useCart.getState().lines.map((l) => [l.id, l.qty])).toEqual([["a", 2], ["b", 1]]);
  expect([attempt(), useCheckout.getState().coupon]).toEqual([null, null]);
});

it("by UPI, then another cart: the waiting order is given up and a new one is placed", async () => {
  const second = { ...upi, order: { number: "RZP-DDDDDD", total: 900 } };
  // Placed whatever became of the first: with a screenshot sent it stands, and this is another order.
  for (const status of ["cancelled", "placed"]) {
    call.mockReset();
    useCheckout.setState({ attempt: null });
    answers({ "POST /orders": [upi, second], "DELETE /orders?upi=1": [{ order: { number: "RZP-CCCCCC", total: 2499, status, paid: false, upi: true } }] });
    await byUpi();
    expect(await byUpi({ expectedTotal: 900 })).toMatchObject({ state: "placed", number: "RZP-DDDDDD" });
    expect(new Set(keys()).size).toBe(2);
    expect([attempt()?.upi?.number, inCart()]).toEqual(["RZP-DDDDDD", 1]);
  }
});

it("a waiting UPI order is checked with the server before it is offered again", async () => {
  const look = (status: string, u: string | null) => ({ order: { status, upiPayment: u && { status: u } } });
  const cases: [unknown, boolean, number][] = [
    [look("placed", "waiting"), true, 1],
    [look("placed", "rejected"), true, 1],
    [offline(), true, 1],
    [look("placed", "submitted"), false, 0],
    [look("confirmed", "approved"), false, 0],
    [look("cancelled", "waiting"), false, 1],
    [new ApiFailure("refused", "Order not found.", 404, "not_found"), false, 1],
  ];
  const line = useCart.getState().lines;
  for (const [answer, kept, left] of cases) {
    useCheckout.setState({ attempt: null });
    useCart.setState({ lines: line });
    answers({ "POST /orders": [upi], "GET /me/orders/RZP-CCCCCC": [answer] });
    await byUpi();
    await checkWaitingUpi();
    expect([attempt() !== null, inCart()]).toEqual([kept, left]);
  }
});

it("no answer: keeps the cart, and pressing again sends the same key", async () => {
  answers({ "POST /orders": [offline(), { ...cod, repeated: true }] });
  expect((await placeOrder(body(), "c1", who)).state).toBe("unknown");
  expect(inCart()).toBe(1);
  expect((await placeOrder(body(), "c1", who)).state).toBe("placed");
  expect(new Set(keys()).size).toBe(1);
});

it("no answer, then another cart: finds the first order instead of making a second", async () => {
  answers({ "POST /orders": [offline()], "DELETE /orders": [{ order: { number: "RZP-AAAAAA", total: 500, status: "placed", paid: false } }] });
  await placeOrder(body(), "c1", who);
  expect(await placeOrder(body({ expectedTotal: 900 }), "c1", who)).toMatchObject({ state: "placed", number: "RZP-AAAAAA" });
  expect(keys()).toHaveLength(1);
});

it("no answer, then another cart, and the first never arrived: a new order with a new key", async () => {
  answers({ "POST /orders": [offline(), cod], "DELETE /orders": [{ order: null }] });
  await placeOrder(body(), "c1", who);
  expect((await placeOrder(body({ expectedTotal: 900 }), "c1", who)).state).toBe("placed");
  expect(new Set(keys()).size).toBe(2);
});

it("won't risk a second order while it can't ask about the first", async () => {
  answers({ "POST /orders": [offline()], "DELETE /orders": [offline()] });
  await placeOrder(body(), "c1", who);
  expect((await placeOrder(body({ expectedTotal: 900 }), "c1", who)).state).toBe("unknown");
  expect(keys()).toHaveLength(1);
});

it("a refusal ends the key, unless the first request is still at work", async () => {
  answers({ "POST /orders": [refused("price_changed"), refused("in_progress")] });
  expect(await placeOrder(body(), "c1", who)).toMatchObject({ state: "refused", code: "price_changed" });
  expect(attempt()).toBeNull();
  await placeOrder(body(), "c1", who);
  expect(attempt()).not.toBeNull();
});

it("online: pays, reports it until the server hears, and is done", async () => {
  razorpay.mockResolvedValue({ state: "paid", proof });
  answers({ "POST /orders": [online], "POST /payments/verify": [offline(), {}] });
  expect(await placeOrder(body({ paymentMethod: "online" }), "c1", who)).toMatchObject({ state: "placed", paid: true });
  expect(inCart()).toBe(0);
});

it("online: closing the payment keeps the cart, and trying again opens the same order", async () => {
  razorpay.mockResolvedValueOnce({ state: "cancelled" }).mockResolvedValueOnce({ state: "paid", proof });
  answers({ "POST /orders": [online, { ...online, repeated: true }], "GET /me/orders/RZP-BBBBBB": [order("pending")], "POST /payments/verify": [{}] });
  expect(await placeOrder(body({ paymentMethod: "online" }), "c1", who)).toMatchObject({ state: "unpaid", sure: true });
  expect(inCart()).toBe(1);
  expect((await placeOrder(body({ paymentMethod: "online" }), "c1", who)).state).toBe("placed");
  expect(new Set(keys()).size).toBe(1);
});

it("online: a payment reported as cancelled that really went through counts as paid", async () => {
  razorpay.mockResolvedValue({ state: "cancelled" });
  answers({ "POST /orders": [online], "GET /me/orders/RZP-BBBBBB": [order("paid")] });
  expect(await placeOrder(body({ paymentMethod: "online" }), "c1", who)).toMatchObject({ state: "placed", paid: true });
});

it("online: paid but unconfirmed says not to pay again", async () => {
  razorpay.mockResolvedValue({ state: "paid", proof });
  answers({ "POST /orders": [online], "POST /payments/verify": [refused("bad_signature")], "GET /me/orders/RZP-BBBBBB": [order("pending")] });
  expect(await placeOrder(body({ paymentMethod: "online" }), "c1", who)).toMatchObject({ state: "unpaid", sure: false });
  expect(attempt()?.number).toBe("RZP-BBBBBB");
});

const unpaidThenCash = async (list: Record<string, unknown[]>) => {
  razorpay.mockResolvedValue({ state: "cancelled" });
  answers({ "GET /me/orders/RZP-BBBBBB": [order("pending")], ...list });
  await placeOrder(body({ paymentMethod: "online" }), "c1", who);
  return placeOrder(body(), "c1", who);
};
const was = (status: string, paid = false) => ({ order: { number: "RZP-BBBBBB", total: 500, status, paid } });
const calls = () => call.mock.calls.map(([p, o]) => `${o?.method ?? "GET"} ${p}`);

it("switching to cash gives up the unpaid order before placing the new one", async () => {
  expect(await unpaidThenCash({ "POST /orders": [online, cod], "DELETE /orders": [was("cancelled")] })).toMatchObject({ state: "placed", number: "RZP-AAAAAA", paid: false });
  expect(calls().filter((c) => c.endsWith(" /orders"))).toEqual(["POST /orders", "DELETE /orders", "POST /orders"]);
  expect(call.mock.calls.find(([, o]) => o?.method === "DELETE")![1].once).toBe(keys()[0]);
  expect(new Set(keys()).size).toBe(2);
});

it("switching to cash when the first payment did go through shows that order, and places no other", async () => {
  expect(await unpaidThenCash({ "POST /orders": [online], "DELETE /orders": [was("confirmed", true)] })).toMatchObject({ state: "placed", number: "RZP-BBBBBB", paid: true });
  expect(keys()).toHaveLength(1);
});

it.each([["the server is unsure about the payment", refused("payment_open"), "refused"], ["there is no answer", offline(), "unknown"]])("switching to cash when %s: orders nothing and can be pressed again", async (_, answer, state) => {
  expect((await unpaidThenCash({ "POST /orders": [online], "DELETE /orders": [answer] })).state).toBe(state);
  expect(keys()).toHaveLength(1);
  expect(attempt()).toMatchObject({ key: keys()[0], number: "RZP-BBBBBB" });
  expect(inCart()).toBe(1);
});

it("another customer on the same phone never continues the last one's order", async () => {
  answers({ "POST /orders": [offline(), cod] });
  await placeOrder(body(), "c1", who);
  await placeOrder(body(), "c2", who);
  expect(new Set(keys()).size).toBe(2);
});
