import { describe, expect, it } from "vitest";
import { directImageUrl, mapSheet, photosFor } from "../listing-import";

const AMAZON_HEADERS = [
  "Car Cover Listing SKU", "Brand Name", "Product Title", "Product Type", "Car Make", "Car Model", "Colour", "Material",
  "Bullet Point 2", "Bullet Point 1", "Product Description", "Selling Price (INR)", "MRP (INR)", "Stock Quantity", "Item Weight", "Main Image URL",
];

function row(values: string[], headers = AMAZON_HEADERS) {
  return Object.fromEntries(headers.map((h, i) => [h, values[i] ?? ""]));
}

describe("mapSheet: marketplace listing template", () => {
  const [r] = mapSheet(
    [row(["rp-cc-creta-blk", "Your Brand", "Car Body Cover for [Car Model]", "Car Body Cover", "Hyundai", "Creta", "Black", "190T polyester", "UV protection", "Water-resistant", "All-weather cover.", "₹981", "1,860", "20", "Enter weight", "https://drive.google.com/file/d/abcdefghij12345/view?usp=sharing"])],
    AMAZON_HEADERS,
  );

  it("reads the product, price and stock", () => {
    expect(r.errors).toEqual([]);
    expect(r.line).toBe(2);
    expect(r.input.sku).toBe("RP-CC-CRETA-BLK");
    expect(r.input.title).toBe("Car Body Cover for Hyundai Creta — Black");
    expect(r.input.price).toBe(981);
    expect(r.input.mrp).toBe(1860);
    expect(r.input.stock).toBe(20);
  });

  it("shelves a car cover and links the car page", () => {
    expect(r.input.department).toBe("covers-guards");
    expect(r.input.group).toBe("exterior");
    expect(r.input.sub).toBe("Car covers");
    expect(r.input.fitment).toEqual(["creta"]);
  });

  it("puts the row in the product type's family with its car and colour", () => {
    expect(r.input.variant).toEqual({ family: "riderzpro-car-body-cover", familyName: "Riderzpro Car Body Cover", car: "Hyundai Creta", colour: "Black" });
  });

  it("orders bullets by number, keeps specs and drops template text", () => {
    expect(r.input.highlights).toEqual(["Water-resistant", "UV protection"]);
    expect(r.input.specs).toEqual([{ label: "Colour", value: "Black" }, { label: "Material", value: "190T polyester" }]);
    expect(r.imageUrls).toHaveLength(1);
  });
});

describe("mapSheet: a plain vehicle list (Vehicle Model, Brand, Price)", () => {
  const headers = ["Vehicle Model", "Brand", "Antenna Status", "Price"];
  const rows = mapSheet(
    [row(["Creta", "Creta", "With Antenna", "981"], headers), row(["Swift", "Maruti Suzuki", "With Antenna", "873"], headers), row(["", "Hyundai", "With Antenna", "873"], headers)],
    headers,
  );

  it("treats Brand as the car's make and fixes a make that is really the model", () => {
    expect(rows[0].input.variant?.car).toBe("Hyundai Creta");
    expect(rows[1].input.variant?.car).toBe("Maruti Suzuki Swift");
    expect(rows[0].input.specs).toContainEqual({ label: "Antenna", value: "With Antenna" });
  });

  it("makes a stable SKU and title when the sheet has none", () => {
    expect(rows[0].input.sku).toBe("CAR-BODY-COVER-HYUNDAI-CRETA");
    expect(rows[0].input.title).toBe("Riderzpro Car Body Cover for Hyundai Creta");
    expect(rows[0].input.mrp).toBe(981);
  });

  it("flags a row with no car and no SKU", () => {
    expect(rows[2].errors.length).toBeGreaterThan(0);
  });
});

describe("mapSheet: checks", () => {
  it("refuses a price above the MRP and a repeated SKU", () => {
    const rows = mapSheet(
      [row(["A1", "", "Cover", "Car Cover", "Tata", "Nexon", "", "", "", "", "", "999", "900"]), row(["a1", "", "Cover", "Car Cover", "Tata", "Punch"])],
      AMAZON_HEADERS,
    );
    expect(rows[0].errors.join(" ")).toMatch(/above the MRP/);
    expect(rows[1].errors.join(" ")).toMatch(/Same SKU as row 2/);
  });
});

describe("photosFor", () => {
  const files = [
    "photos/Black Cover/Hyundai Creta/2.png",
    "photos/Black Cover/Hyundai Creta/1.png",
    "photos/Black Cover/img 1.png",
    "photos/Silver Cover/Hyundai Creta/1.png",
    "photos/Jungle Car Cover/Hyundai Creta/1.png",
    "photos/Black Cover/Hyundai Creta Electric/1.png",
    "photos/Black Cover/.DS_Store",
  ].map((path) => ({ path }));
  const [creta] = mapSheet([row(["RP-1", "", "", "Car Body Cover", "Hyundai", "Creta", "Black"])], AMAZON_HEADERS);
  const [jungle] = mapSheet([row(["RP-2", "", "", "Car Body Cover", "Hyundai", "Creta", "Jungle Camo"])], AMAZON_HEADERS);

  it("takes the car's folder in its colour, then the colour's shared photos", () => {
    expect(photosFor(creta, files, ["Black", "Silver", "Jungle Camo"]).map((f) => f.path)).toEqual([
      "photos/Black Cover/Hyundai Creta/1.png",
      "photos/Black Cover/Hyundai Creta/2.png",
      "photos/Black Cover/img 1.png",
    ]);
  });

  it("matches a colour folder by the colour's first word", () => {
    expect(photosFor(jungle, files, ["Black", "Silver", "Jungle Camo"]).map((f) => f.path)).toEqual(["photos/Jungle Car Cover/Hyundai Creta/1.png"]);
  });

  it("prefers a folder named after the SKU", () => {
    const withSku = [...files, { path: "photos/RP-1/front.jpg" }];
    expect(photosFor(creta, withSku, ["Black"]).map((f) => f.path)).toEqual(["photos/RP-1/front.jpg"]);
  });
});

describe("directImageUrl", () => {
  it("turns a Drive share link into a download link", () => {
    expect(directImageUrl("https://drive.google.com/file/d/1Ao_aqaPoZlmpxf6hKGTAIdFLhGKlYXGC/view?usp=drivesdk")).toBe(
      "https://drive.google.com/uc?export=download&id=1Ao_aqaPoZlmpxf6hKGTAIdFLhGKlYXGC",
    );
    expect(directImageUrl("https://example.com/a.jpg")).toBe("https://example.com/a.jpg");
  });
});

describe("another maker's products, one set of photos for every car", () => {
  const headers = ["SKU", "Brand Name", "Product Type", "Car Make", "Car Model", "Selling Price (INR)", "MRP (INR)", "Parent SKU", "Listing Name", "Department", "Sub Category"];
  const line = (sku: string, make: string, model: string, price: string) => row([sku, "Accufit", "7D Mats", make, model, price, "9,000", "ACC-7D", "Accufit 7D Mats", "Interior", "Floor Mats"], headers);
  const [creta, swift] = mapSheet([line("ACC-7D-CRETA", "Hyundai", "Creta", "4999"), line("ACC-7D-SWIFT", "Maruti Suzuki", "Swift", "4499")], headers);

  it("keeps the brand, and gives each car its price in one listing", () => {
    expect([creta.errors, swift.errors]).toEqual([[], []]);
    expect([creta.input.brand, creta.input.title]).toEqual(["Accufit", "Accufit 7D Mats for Hyundai Creta"]);
    expect([creta.input.price, swift.input.price]).toEqual([4999, 4499]);
    expect(creta.input.variant).toEqual({ family: "acc-7d", familyName: "Accufit 7D Mats", car: "Hyundai Creta", colour: null });
    expect(swift.input.variant?.family).toBe("acc-7d");
    expect(creta.input.group).toBe("floor-mats");
  });

  it("uses the listing's folder for every car, unless a car has photos of its own", () => {
    const files = ["Photos/Accufit 7D Mats/2.jpg", "Photos/Accufit 7D Mats/1.jpg", "Photos/Other Mats/1.jpg", "Photos/ACC-7D-SWIFT/1.jpg"].map((path) => ({ path }));
    expect(photosFor(creta, files, []).map((f) => f.path)).toEqual(["Photos/Accufit 7D Mats/1.jpg", "Photos/Accufit 7D Mats/2.jpg"]);
    expect(photosFor(swift, files, []).map((f) => f.path)).toEqual(["Photos/ACC-7D-SWIFT/1.jpg"]);
  });

  it("takes the template's \"Your Brand\" and an empty cell as no brand", () => {
    const [a, b] = mapSheet([{ ...line("A", "Hyundai", "Creta", "1"), "Brand Name": "Your Brand" }, { ...line("B", "Hyundai", "Creta", "1"), "Brand Name": "" }], headers);
    expect([a.input.brand, b.input.brand]).toEqual([null, null]);
  });
});
