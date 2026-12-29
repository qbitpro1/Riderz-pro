import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanReference, REFERENCE_RE, UPI_ID, upiLink } from "./upi";
import { cashMax, paysUpi } from "./ways";

describe("the QR code of an order", () => {
  it("pays our own account, exactly the order's amount, with its number as the note", () => {
    const u = new URL(upiLink(2074, "RZP-ABC234"));
    expect(u.protocol).toBe("upi:");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ pa: UPI_ID, pn: "INDUS ENTERPRISES", am: "2074.00", cu: "INR", tn: "RZP-ABC234" });
    expect(u.searchParams.getAll("am")).toHaveLength(1);
  });
  it("is never made for a wrong amount", () => {
    for (const bad of [0, -5, 10.5, NaN, Infinity]) expect(() => upiLink(bad, "RZP-ABC234")).toThrow();
  });
});

describe("the transaction ID a customer types", () => {
  it("loses its spaces and may be left out", () => {
    expect(cleanReference(" 4123 5678 9012 ")).toBe("412356789012");
    expect(cleanReference("  ")).toBeNull();
    expect(REFERENCE_RE.test("412356789012")).toBe(true);
    expect(REFERENCE_RE.test("123")).toBe(false);
    expect(REFERENCE_RE.test("4123<script>")).toBe(false);
  });
});

describe("cash on delivery beside UPI", () => {
  afterEach(() => void vi.unstubAllEnvs());
  it("stops at 1,000 rupees, unless UPI is off or another limit is set", () => {
    vi.stubEnv("COD_MAX_TOTAL", "");
    vi.stubEnv("UPI_PAYMENTS", "");
    expect([paysUpi(), cashMax()]).toEqual([true, 1000]);
    vi.stubEnv("UPI_PAYMENTS", "off");
    expect([paysUpi(), cashMax()]).toEqual([false, 10_000]);
    vi.stubEnv("COD_MAX_TOTAL", "2500");
    expect(cashMax()).toBe(2500);
  });
});
