import { describe, expect, it } from "vitest";
import { SHEET_COLUMNS, carSlug, draftReason, importContent, mapSheet, photosFor, templateCsv } from "../catalogue-import";

/** A CSV line as cells (quoted cells may hold commas). */
const cells = (line: string) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)].slice(0, -1).map((m) => m[1].replace(/^"|"$/g, "").replace(/""/g, '"'));

/** The template's rows as the server's sheet reader gives them. */
function templateRows() {
  const [head, ...body] = templateCsv().replace(/^\uFEFF/, "").trim().split("\r\n").map(cells);
  return { headers: head, rows: body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""]))) };
}

describe("car names", () => {
  it("accepts a slug, a model name or make and model, and universal", () => {
    expect(carSlug("creta")).toBe("creta");
    expect(carSlug("Hyundai Creta")).toBe("creta");
    expect(carSlug("Maruti Suzuki Swift")).toBe("swift");
    expect(carSlug("Maruti Swift")).toBe("swift");
    expect(carSlug("Universal")).toBe("universal");
    expect(carSlug("Flying Carpet")).toBeNull();
  });
});

describe("the template", () => {
  it("has every column, and its example rows map without errors", () => {
    const { headers, rows } = templateRows();
    expect(headers).toEqual(SHEET_COLUMNS.map((c) => c.header));
    const sheet = mapSheet(headers, rows);
    expect(sheet.problem).toBeNull();
    expect(sheet.ignored).toEqual([]);
    expect(sheet.products.map((p) => p.errors)).toEqual([[], [], []]);

    const [mats, black] = sheet.products;
    expect(mats.item).toMatchObject({ sku: "MAT-3D-UNI", price: 2499, mrp: 3499, stock: 25, fitment: ["universal"] });
    expect(mats.item?.specs).toEqual([
      { label: "Material", value: "TPE" },
      { label: "Pieces", value: "5" },
    ]);
    expect(mats.photoNames).toEqual(["MAT-3D-UNI.jpg"]);
    // An option for one car fits that car.
    expect(black.item).toMatchObject({ listing: "Leatherette Seat Cover", colour: "Black", car: "creta", fitment: ["creta"] });
    expect(importContent(black.item!, "Indus", ["fil_x"]).variant).toMatchObject({ family: "leatherette-seat-cover", car: "creta" });
    expect(importContent(mats.item!, "Indus", []).department).toBe("interior");
  });
});

describe("mapping a sheet", () => {
  it("matches loose headers and reads rupee amounts", () => {
    const sheet = mapSheet(["Product Name", "Selling Price (₹)", "Qty", "Color", "Listing name"], [
      { "Product Name": "Seat cover red", "Selling Price (₹)": "₹1,299", Qty: "3", Color: "Red", "Listing name": "Seat cover" },
    ]);
    expect(sheet.products[0].item).toMatchObject({ title: "Seat cover red", price: 1299, stock: 3, colour: "Red", listing: "Seat cover" });
  });

  it("needs Title and Price columns", () => {
    expect(mapSheet(["Name", "Stock"], [{ Name: "x", Stock: "1" }]).problem).toMatch(/Price column/);
  });

  it("reports each bad row in the sheet's words and skips blank rows", () => {
    const sheet = mapSheet(["Title", "Price", "MRP", "Fits", "Colour"], [
      { Title: "Mats", Price: "500", MRP: "400", Fits: "", Colour: "" },
      { Title: "", Price: "", MRP: "", Fits: "", Colour: "" },
      { Title: "Cover", Price: "900", MRP: "", Fits: "Flying Carpet", Colour: "Red" },
    ]);
    expect(sheet.products.map((p) => p.line)).toEqual([2, 4]);
    expect(sheet.products[0].errors).toEqual(["Price: Selling price cannot be above MRP"]);
    expect(sheet.products[1].errors).toEqual([
      'Fits: "Flying Carpet" is not a car model we know. Use a name such as Hyundai Creta, or universal',
      "Listing: Give the listing these options belong to (the same name on every option)",
    ]);
  });

  it("refuses an SKU used twice, one the store already has, and an option given twice", () => {
    const sheet = mapSheet(
      ["Title", "SKU", "Price", "Listing", "Car model"],
      [
        { Title: "A", SKU: "S-1", Price: "10", Listing: "Cover", "Car model": "creta" },
        { Title: "B", SKU: "s-1", Price: "10", Listing: "", "Car model": "" },
        { Title: "C", SKU: "OLD", Price: "10", Listing: "", "Car model": "" },
        { Title: "D", SKU: "S-4", Price: "10", Listing: "cover", "Car model": "Hyundai Creta" },
      ],
      ["old"],
    );
    expect(sheet.products.map((p) => p.errors.length > 0)).toEqual([false, true, true, true]);
    expect(sheet.products[1].errors[0]).toMatch(/Same SKU as row 2/);
    expect(sheet.products[2].errors[0]).toMatch(/already one of your products/);
    expect(sheet.products[3].errors[0]).toMatch(/Same listing, colour, size and car as row 2/);
    expect(sheet.products[3].item).toBeNull();
  });

  it("keeps a product with no photo as a draft, and says why", () => {
    const [p] = mapSheet(["Title", "Price", "Category"], [{ Title: "Universal mats", Price: "999", Category: "Floor mats" }]).products;
    expect(draftReason(importContent(p.item!, "Indus", []))).toMatch(/photo/i);
    expect(draftReason(importContent(p.item!, "Indus", ["fil_preview000000"]))).toBeNull();
  });
});

describe("photos", () => {
  const files = ["Photos/MAT-1.jpg", "Photos/MAT-1-2.jpg", "Photos/SC-9/2.png", "Photos/SC-9/1.png", "Photos/other.jpg", "Photos/.hidden/MAT-1.jpg", "Photos/notes.txt"].map((path) => ({ path }));

  it("finds photos named in the row, with or without .jpg", () => {
    const [p] = mapSheet(["Title", "Price", "Photos"], [{ Title: "Mats", Price: "10", Photos: "other.jpg, MAT-1-2, missing.jpg" }]).products;
    const { photos, missing } = photosFor(p, files);
    expect(photos.map((f) => f.path)).toEqual(["Photos/other.jpg", "Photos/MAT-1-2.jpg"]);
    expect(missing).toEqual(["missing.jpg"]);
  });

  it("otherwise finds them by SKU: a folder, or files named after it", () => {
    const sheet = mapSheet(["Title", "SKU", "Price"], [
      { Title: "Mats", SKU: "MAT-1", Price: "10" },
      { Title: "Covers", SKU: "SC-9", Price: "10" },
      { Title: "None", SKU: "ZZ", Price: "10" },
    ]);
    expect(sheet.products.map((p) => photosFor(p, files).photos.map((f) => f.path))).toEqual([
      ["Photos/MAT-1-2.jpg", "Photos/MAT-1.jpg"],
      ["Photos/SC-9/1.png", "Photos/SC-9/2.png"],
      [],
    ]);
  });

  it("keeps links from the sheet as photos", () => {
    const [p] = mapSheet(["Title", "Price", "Image URL"], [{ Title: "Mats", Price: "10", "Image URL": "https://example.com/a.jpg" }]).products;
    expect(p.item?.images).toEqual(["https://example.com/a.jpg"]);
  });
});
