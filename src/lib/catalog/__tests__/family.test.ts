import { describe, expect, it } from "vitest";
import { bySize, forCar, modelTitle, vehicleWord } from "../family";
import type { FamilyMember } from "../types";

const swift: FamilyMember = { slug: "cover-swift-black", href: "/products/cover-swift-black", price: 873, mrp: 1860, image: { kind: "none" }, buyable: true, availability: "in-stock" };
const card = {
  slug: "cover-creta-black",
  href: "/products/cover-creta-black",
  price: 873,
  mrp: 1860,
  tier: "value" as const,
  priceFrom: true,
  image: { kind: "remote" as const, src: "/api/files/fil_x", alt: "Cover", fit: "contain" as const, tone: "light" as const },
  buyable: true,
  availability: "in-stock",
  family: { cars: 2, colours: 1, colour: "Black", byCar: { swift } },
};

describe("forCar", () => {
  it("opens and prices the chosen car's own product", () => {
    const c = forCar(card, "swift");
    expect(c.href).toBe("/products/cover-swift-black");
    expect(c.slug).toBe("cover-swift-black");
    expect(c.priceFrom).toBe(false);
    expect(c.mrp).toBe(1860);
  });

  it("keeps the card's photo when the member has none", () => {
    expect(forCar(card, "swift").image).toEqual(card.image);
  });

  it("leaves the card alone without a car, or for a car the family doesn't cover", () => {
    expect(forCar(card, null)).toBe(card);
    expect(forCar(card, "thar")).toBe(card);
  });
});

describe("vehicleWord", () => {
  it("tells bike listings from car ones", () => {
    expect(["Bike covers", "Riderzpro Bike Cover", "Two Wheeler", "Scooty cover"].map(vehicleWord)).toEqual(["bike", "bike", "bike", "bike"]);
    expect(["Car covers", "Riderzpro Car Body Cover", "Speakers"].map(vehicleWord)).toEqual(["car", "car", "car"]);
  });
});

describe("bySize", () => {
  it("is true for bulbs and wiper blades only", () => {
    expect(["Motherson LED Headlight Bulb, 120W", "LED bulbs", "Wiper blades", "Motherson Aerowipe Wiper Blade"].map(bySize)).toEqual([true, true, true, true]);
    expect(["Riderzpro Car Body Cover", "Motherson Roof Rails", "Fog lamps", "Bike covers"].map(bySize)).toEqual([false, false, false, false]);
  });
  it("names a size without \"for\"", () => {
    expect(modelTitle({ familyName: "Motherson Aerowipe Wiper Blade", car: "16 inch (400 mm)" })).toBe("Motherson Aerowipe Wiper Blade, 16 inch (400 mm)");
    expect(modelTitle({ familyName: "Riderzpro Car Body Cover", car: "Hyundai Creta" })).toBe("Riderzpro Car Body Cover for Hyundai Creta");
  });
});
