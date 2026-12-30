import { describe, expect, it } from "vitest";
import { registrationSchema } from "./schema";
import { indiaDay, period, readWarranty } from "./types";

const good = { name: "Asha", mobile: "+91 98765 43210", product: "car_cover", vehicle: "Creta", boughtFrom: "meesho", boughtOn: indiaDay(), terms: true };

describe("product registration", () => {
  it("is not a yes to offers unless one was given", () => {
    expect(registrationSchema.parse(good)).toMatchObject({ mobile: "9876543210", offers: false, orderRef: null, productName: null });
  });
  it("needs the terms agreed to", () => {
    for (const terms of [false, undefined]) expect(registrationSchema.safeParse({ ...good, terms }).success).toBe(false);
  });
  it("refuses days that don't exist, are ahead or too long ago", () => {
    for (const boughtOn of ["2026-02-30", "", "9999-01-01", "2001-01-01"]) expect(registrationSchema.safeParse({ ...good, boughtOn }).success).toBe(false);
  });
  it("asks for the name only of something else", () => {
    expect(registrationSchema.safeParse({ ...good, product: "other" }).success).toBe(false);
    expect(registrationSchema.parse({ ...good, productName: "left over" }).productName).toBeNull();
  });
  it("promises no period unless a sensible one is set", () => {
    expect(readWarranty(undefined).coverMonths).toBe(1);
    for (const v of [{}, { coverMonths: 0 }, { coverMonths: "6" }, { coverMonths: 99 }]) expect(readWarranty(v).coverMonths).toBeNull();
    expect(readWarranty({ coverMonths: 6 }).coverMonths).toBe(6);
  });
  it("uses India's date and plain periods", () => {
    expect(indiaDay(new Date("2026-12-30T19:00:00Z"))).toBe("2026-12-31");
    expect([1, 6, 12, 18, 24].map(period)).toEqual(["1 month", "6 months", "1 year", "18 months", "2 years"]);
  });
});
