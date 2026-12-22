import { describe, expect, it } from "vitest";
import { codCollection } from "./cod-collect";

const part = (id: string, subtotal: number, status = "new") => ({ id, subtotal, status });

describe("codCollection", () => {
  it("one seller: items plus the delivery charge", () => {
    expect(codCollection({ shipping: 149, discount: 0 }, [part("a", 900)], 0)).toEqual({ byParcel: { a: 1049 }, total: 1049 });
  });
  it("two sellers: the delivery charge is collected once", () => {
    expect(codCollection({ shipping: 149, discount: 0 }, [part("a", 500), part("b", 700)], 0)).toEqual({ byParcel: { a: 649, b: 700 }, total: 1349 });
  });
  it("a cancelled part owes nothing and passes the delivery charge on", () => {
    expect(codCollection({ shipping: 149, discount: 0 }, [part("a", 500, "cancelled"), part("b", 700)], 0)).toEqual({ byParcel: { a: 0, b: 849 }, total: 849 });
  });
  it("Riderzpro's own parcel carries the delivery charge and the coupon", () => {
    expect(codCollection({ shipping: 149, discount: 100 }, [part("a", 500)], 1000)).toEqual({ byParcel: { house: 1049, a: 500 }, total: 1549 });
  });
  it("nothing is owed once every part is cancelled", () => {
    expect(codCollection({ shipping: 149, discount: 0 }, [part("a", 500, "cancelled")], 0).total).toBe(0);
  });
});
