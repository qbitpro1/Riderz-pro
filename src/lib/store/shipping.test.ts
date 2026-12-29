import { describe, expect, it } from "vitest";
import { FAQ_GROUPS } from "@/lib/data/faq";
import { LEGAL_POLICIES, SUPPORT_POLICIES } from "@/lib/data/policies";
import { organizationLd } from "@/lib/data/seo";
import { DEFAULT_DELIVERY, DELIVERY_SENTENCE, deliverySentence, freeDeliveryLine, readDelivery, shippingFor, withDelivery } from "./shipping";

const free = { freeOver: 0, fee: 149 };
const over999 = { freeOver: 999, fee: 80 };

describe("the delivery charge", () => {
  it("is free from the amount the owner set, and on everything at 0", () => {
    expect([998, 999, 1000].map((n) => shippingFor(n, over999))).toEqual([80, 0, 0]);
    expect([0, 1, 50_000].map((n) => shippingFor(n, free))).toEqual([0, 0, 0]);
  });
  it("falls back to the usual rule when the saved value is missing or broken", () => {
    for (const v of [undefined, null, "x", {}, { freeOver: -1, fee: 149 }, { freeOver: 999 }, { freeOver: 9.5, fee: 149 }, { freeOver: "0", fee: 149 }, { freeOver: 999, fee: 0 }]) expect(readDelivery(v)).toEqual(DEFAULT_DELIVERY);
    expect(readDelivery({ freeOver: 0, fee: 149 })).toEqual(free);
  });
  it("is said the same way everywhere", () => {
    expect(freeDeliveryLine(over999)).toBe("Free delivery over ₹999");
    expect(freeDeliveryLine(free)).toBe("Free delivery on every order");
    expect(deliverySentence(over999)).toContain("₹999 or more; below that it's a flat ₹80");
    for (const texts of [FAQ_GROUPS, SUPPORT_POLICIES]) {
      expect(JSON.stringify(texts)).toContain(DELIVERY_SENTENCE);
      const filled = JSON.stringify(withDelivery(texts, free));
      expect(filled).toContain("Standard delivery is free on every order.");
      expect(filled).not.toContain("{{");
    }
    // Shown without withDelivery().
    expect(JSON.stringify(LEGAL_POLICIES)).not.toContain("{{");
    expect(organizationLd(free).hasShippingService.shippingConditions).toEqual([expect.objectContaining({ shippingRate: expect.objectContaining({ value: 0 }) })]);
  });
});
