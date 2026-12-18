import { describe, expect, it } from "vitest";
import { productContentSchema, variantSchema } from "../validators";

const base = {
  title: "Premium Body Cover",
  brand: "Acme",
  department: "covers-guards",
  groupSlug: "exterior",
  partType: "aftermarket",
  hsn: "6307",
  gstRate: 18,
  warrantyMonths: null,
  summary: null,
  highlights: [],
  specs: [],
  fitment: ["creta"],
  images: ["fil_0123456789"],
};

describe("listing options (variantSchema)", () => {
  it("makes the listing key from the name and blanks empty choices", () => {
    expect(variantSchema.parse({ listing: "  Premium Car Body Cover ", colour: "Black", size: "", car: null })).toEqual({
      listing: "Premium Car Body Cover",
      family: "premium-car-body-cover",
      colour: "Black",
      size: null,
      car: null,
    });
  });

  it("ignores a family sent by the browser", () => {
    expect(variantSchema.parse({ listing: "Seat Covers", family: "someone-elses", size: "L" }).family).toBe("seat-covers");
  });

  it("needs a colour, size or car model", () => {
    const r = variantSchema.safeParse({ listing: "Seat Covers", colour: " ", size: null });
    expect(r.success).toBe(false);
  });

  it("needs a listing name with letters or numbers", () => {
    expect(variantSchema.safeParse({ listing: "--", colour: "Black" }).success).toBe(false);
  });
});

describe("a product with options (productContentSchema)", () => {
  it("is still valid without options", () => {
    const r = productContentSchema.safeParse(base);
    expect(r.success && r.data.variant).toBe(null);
  });

  it("an option for one car must fit that car", () => {
    const ok = productContentSchema.safeParse({ ...base, variant: { listing: "Body Cover", car: "creta" } });
    expect(ok.success).toBe(true);
    const bad = productContentSchema.safeParse({ ...base, fitment: ["universal"], variant: { listing: "Body Cover", car: "creta" } });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.path).toEqual(["fitment"]);
  });
});
