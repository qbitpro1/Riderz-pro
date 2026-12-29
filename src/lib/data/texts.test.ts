import { afterEach, describe, expect, it, vi } from "vitest";
import type { ShopItem } from "@/lib/catalog/types";
import { coversOnSale } from "./home-slides";
import { hasOe } from "./nav";

vi.mock("server-only", () => ({}));

const item = (title: string, buyable: boolean) => ({ title, sub: "", category: "covers-guards" as const, group: "exterior", price: 999, buyable });

describe("texts that depend on what is in the shop", () => {
  it("promotes the covers that can be bought, car and bike in turns, and no others", () => {
    const names = (items: ReturnType<typeof item>[]) => coversOnSale(items as unknown as ShopItem[]).map((i) => i.title);
    expect(names([item("Waterproof Bike Cover", false), item("Door Guards", true)])).toEqual([]);
    expect(names([item("Bike Cover", true), item("Car Cover A", true), item("Car Cover B", true)])).toEqual(["Car Cover A", "Bike Cover", "Car Cover B"]);
  });
  it("shows an OE link only where there are OE parts", () => {
    expect(hasOe(undefined)).toBe(false);
    expect(hasOe({ interior: ["seat-covers"] })).toBe(false);
    expect(hasOe({ interior: ["seat-covers", "oe"] }, "interior")).toBe(true);
    expect(hasOe({ interior: ["seat-covers", "oe"] }, "exterior")).toBe(false);
  });
});

describe("texts about paying", () => {
  afterEach(() => void vi.unstubAllEnvs());
  const load = async (env: Record<string, string>) => {
    vi.resetModules();
    for (const k of ["UPI_PAYMENTS", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "CASH_ON_DELIVERY", "COD_MAX_TOTAL"]) vi.stubEnv(k, env[k] ?? "");
    const { FAQ_GROUPS } = await import("./faq");
    const { SUPPORT_POLICIES } = await import("./policies");
    const { paysOnline, paysCash } = await import("@/lib/payments/ways");
    return { faq: JSON.stringify(FAQ_GROUPS), pay: JSON.stringify(SUPPORT_POLICIES.find((p) => p.slug === "payments")), online: paysOnline(), cash: paysCash() };
  };
  it("offer UPI and cash up to 1,000 rupees as the shop is set up today, and say what a screenshot is kept for", async () => {
    const t = await load({});
    expect(t.faq).toMatch(/pay by UPI \(signed in: scan our QR code.*cash on delivery \(signed in, on orders up to ₹1,000\)/);
    expect(t.pay).toMatch(/INDUS ENTERPRISES/);
    expect(t.pay).not.toMatch(/Razorpay/);
    const { LEGAL_POLICIES } = await import("./policies");
    const privacy = JSON.stringify(LEGAL_POLICIES.find((p) => p.slug === "privacy"));
    expect(privacy).toMatch(/payment screenshot you send us/);
    expect(privacy).not.toMatch(/Razorpay/);
    const { paymentReply } = await import("@/lib/server/assistant/web-local");
    expect(paymentReply(false)).toMatch(/by UPI.*, or in cash or by UPI on delivery \(sign in first; orders up to ₹1,000\)/);
  });
  it("offer only cash on delivery without UPI and Razorpay's keys, up to its limit", async () => {
    const t = await load({ UPI_PAYMENTS: "off", COD_MAX_TOTAL: "15000" });
    expect([t.online, t.cash]).toEqual([false, true]);
    expect(t.faq).not.toMatch(/Razorpay/);
    expect(t.pay).not.toMatch(/Razorpay/);
    expect(t.faq).toMatch(/cash on delivery \(signed in, on orders up to ₹15,000\)/);
  });
  it("and the assistant says the same", async () => {
    await load({ UPI_PAYMENTS: "off", COD_MAX_TOTAL: "15000" });
    const { paymentReply } = await import("@/lib/server/assistant/web-local");
    expect(paymentReply(false)).toBe("At checkout you can pay in cash or by UPI on delivery (sign in first; orders up to ₹15,000).");
    expect(paymentReply(true)).toMatch(/online with UPI.*, or in cash/);
    vi.stubEnv("CASH_ON_DELIVERY", "off");
    expect(paymentReply(false)).toMatch(/paused right now/);
  });
  it("offer online payment once the keys are set, and no cash when it is switched off", async () => {
    const t = await load({ RAZORPAY_KEY_ID: "rzp_test_x", RAZORPAY_KEY_SECRET: "x", CASH_ON_DELIVERY: "off" });
    expect(t.faq).toMatch(/Razorpay/);
    expect(t.pay).toMatch(/Razorpay/);
    expect(t.pay).not.toMatch(/you can choose to pay in cash/);
  });
});
