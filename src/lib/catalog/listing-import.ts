/**
 * BULK LISTING IMPORT: SHEET ROW → PRODUCT
 *
 * Turns one row of a marketplace-style listing sheet (the Amazon/Flipkart flat-file columns, or a
 * plain "Vehicle Model, Brand, Price" list) into a Riderzpro catalogue product. Column names are
 * matched loosely ("Selling Price (INR)", "selling price", "Price" all work), so the same sheet the
 * team keeps for the marketplaces can be uploaded as it is.
 *
 * Every row becomes one product (one SKU, its own price, stock and photos). Rows that share a
 * listing family (the "Parent SKU" / "Listing group" column, or by default the product type, e.g.
 * every "Car Body Cover" row) are shown on the site as one listing with car-model and colour
 * pickers, like a marketplace variation family.
 *
 * Client-safe (the import page matches photos with it in the browser): no server imports.
 */

import { ALL_MODELS } from "@/lib/data/vehicles";
import { DEPARTMENTS, type DepartmentSlug } from "@/lib/data/taxonomy";

export const HOUSE_BRAND_NAME = "Riderzpro";
export const MAX_PHOTOS = 8;

/** A product ready to be saved (Add product form and import alike). */
export type ListingInput = {
  sku: string;
  /** The maker, e.g. "Accufit". Null: Riderzpro's own, or the brand a product with this SKU has already. */
  brand: string | null;
  title: string;
  department: DepartmentSlug;
  group: string;
  sub: string;
  price: number | null;
  mrp: number | null;
  /** Null: not counted (always available). */
  stock: number | null;
  summary: string | null;
  highlights: string[];
  specs: { label: string; value: string }[];
  /** Vehicle model slugs from the vehicle catalogue. */
  fitment: string[];
  warranty: string | null;
  keywords: string;
  variant: { family: string; familyName: string; car: string | null; colour: string | null } | null;
};

/** One sheet row after mapping: the product, any photo URLs it names, and what is wrong with it. */
export type ImportRow = {
  /** 1-based row number in the sheet (the header is row 1). */
  line: number;
  input: ListingInput;
  /** Photo links from the sheet (any public image URL or a Google Drive share link). */
  imageUrls: string[];
  /** The car make and model as written, for matching photo folders. */
  make: string;
  model: string;
  errors: string[];
  warnings: string[];
};

/* ------------------------------------------------------------------ helpers */

/** Lower-case letters and digits only: "Selling Price (INR)" → "sellingpriceinr". */
export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 90)
    .replace(/-+$/, "");
}

/** Template text left in a cell ("Enter weight", "Verify", "Describe actual material") is not data. */
function placeholder(v: string): boolean {
  return /^(enter|verify|describe|yes,? if applicable|n\/?a$|-+$|tbd|list only)/i.test(v.trim());
}

function money(v: string): number | null | "bad" {
  const t = v.replace(/[₹,\s]|rs\.?|inr/gi, "");
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return "bad";
  return Math.round(n);
}

/* ------------------------------------------------------------------ columns */

const COLUMNS = {
  sku: ["carcoverlistingsku", "sku", "sellersku", "itemsku", "productsku", "listingsku", "skucode", "productid"],
  title: ["producttitle", "title", "itemname", "productname", "name", "listingtitle"],
  brandName: ["brandname", "yourbrand", "sellerbrand", "productbrand"],
  productType: ["producttype", "itemtype", "type", "productcategory"],
  make: ["carmake", "make", "vehiclemake", "vehiclebrand", "carbrand", "bikemake", "bikebrand", "manufacturer"],
  model: ["carmodel", "vehiclemodel", "model", "compatiblemodel", "bikemodel", "compatiblevehicle", "setname"],
  colour: ["colour", "color", "colourname", "colorname", "style", "stylename", "pattern"],
  price: ["sellingpriceinr", "sellingprice", "price", "saleprice", "yourprice", "ourprice", "offerprice"],
  mrp: ["mrpinr", "mrp", "maximumretailprice", "listprice"],
  stock: ["stockquantity", "stock", "quantity", "qty", "inventory", "availablequantity"],
  description: ["productdescription", "description", "longdescription", "about"],
  keywords: ["searchkeywords", "keywords", "searchterms", "generickeywords"],
  family: ["parentsku", "listinggroup", "family", "parent", "variationgroup", "parentage"],
  familyName: ["listingname", "parentname", "familyname", "parenttitle"],
  warranty: ["warranty", "warrantydescription", "warrantyperiod"],
  department: ["department", "shopcategory", "sitecategory"],
  group: ["shopgroup", "subcategory", "group"],
} as const;

const BULLET = /^(bulletpoint|keyfeature|feature|highlight)(\d+)$/;
const IMAGE = /^(mainimageurl|mainimage|imageurl\d*|image\d+|image\d*url|otherimageurl\d*|otherimage\d*|swatchimageurl|photourl\d*|photo\d+)$/;

/** Columns shown under "Specifications" on the product page, with their label. */
const SPEC_COLUMNS: Record<string, string> = {
  material: "Material",
  fittype: "Fit",
  waterproof: "Waterproof",
  waterresistance: "Water resistance",
  uvprotection: "UV protection",
  dustprotection: "Dust protection",
  fasteningtype: "Fastening",
  mirrorpockets: "Mirror pockets",
  antennastatus: "Antenna",
  antenna: "Antenna",
  antennapocket: "Antenna pocket",
  packquantity: "Pack quantity",
  includedcomponents: "In the box",
  itemweight: "Weight",
  productdimensions: "Dimensions",
  modelyear: "Model years",
  size: "Size",
  lining: "Lining",
  gsm: "GSM",
};

/** Header (as written) → normalised key, for one sheet. */
export type Header = { raw: string; key: string };

function cell(row: Record<string, string>, headers: Header[], names: readonly string[]): string {
  for (const n of names) {
    const h = headers.find((x) => x.key === n);
    const v = h ? (row[h.raw] ?? "").trim() : "";
    if (v && !placeholder(v)) return v;
  }
  return "";
}

/* ------------------------------------------------------------------ vehicles */

/** The vehicle-catalogue model a make and model name refer to, if any. */
export function findVehicle(make: string, model: string) {
  const m = norm(model);
  if (!m) return undefined;
  const mk = norm(make);
  const byName = ALL_MODELS.filter((x) => norm(x.name) === m || norm(`${x.brand} ${x.name}`) === m);
  if (byName.length <= 1) return byName[0];
  return byName.find((x) => norm(x.brand) === mk || norm(x.brandSlug) === mk) ?? byName[0];
}

const KNOWN_MAKES = new Set(ALL_MODELS.map((m) => norm(m.brand)));

/** "Hyundai Creta": the make once, even when a sheet puts the model in the make column too. */
function carLabel(make: string, model: string): { make: string; model: string; label: string } {
  let mk = make.trim();
  const md = model.trim();
  const vehicle = findVehicle(mk, md);
  // A "Brand" column holding the model itself (Creta / Creta) or an unknown make: use the catalogue's make.
  if (vehicle && (!mk || norm(mk) === norm(md) || !KNOWN_MAKES.has(norm(mk)))) mk = vehicle.brand;
  if (mk && norm(md).startsWith(norm(mk))) return { make: mk, model: md, label: md };
  return { make: mk, model: md, label: [mk, md].filter(Boolean).join(" ") };
}

/* ------------------------------------------------------------------ shelving */

function shelve(productType: string, title: string, dept: string, group: string): { department: DepartmentSlug; group: string; sub: string } | string {
  if (dept) {
    const d = DEPARTMENTS.find((x) => x.slug === slugify(dept) || norm(x.name) === norm(dept));
    if (!d) return `Unknown department "${dept}".`;
    const g = group ? d.groups.find((x) => x.slug === slugify(group) || norm(x.name) === norm(group)) : d.groups[0];
    if (!g) return `Unknown group "${group}" in ${d.name}.`;
    return { department: d.slug, group: g.slug, sub: productType || g.subs[0] || g.name };
  }
  const text = `${productType} ${title}`;
  if (/\b(bike|scooter|two[\s-]*wheeler|motorcycle)\b/i.test(text)) return { department: "covers-guards", group: "exterior", sub: "Bike covers" };
  if (/\bcovers?\b/i.test(text)) return { department: "covers-guards", group: "exterior", sub: "Car covers" };
  return "Add a Department column (e.g. Covers & Guards) for products that are not covers.";
}

/* ------------------------------------------------------------------ the row */

/** Maps one sheet row. `line` is its row number in the sheet. */
export function mapRow(row: Record<string, string>, headers: Header[], line: number): ImportRow {
  const errors: string[] = [];
  const warnings: string[] = [];
  const get = (k: keyof typeof COLUMNS) => cell(row, headers, COLUMNS[k]);

  // "Brand" alone means the car's make in a vehicle list, and the product's brand in a listing template.
  const hasMakeColumn = headers.some((h) => (COLUMNS.make as readonly string[]).includes(h.key));
  const plainBrand = cell(row, headers, ["brand"]);
  const rawMake = get("make") || (hasMakeColumn ? "" : plainBrand);
  const brand = (get("brandName") || (hasMakeColumn ? plainBrand : "")).replace(/^your brand$/i, "").replace(/\s+/g, " ").slice(0, 60) || null;
  const maker = brand ?? HOUSE_BRAND_NAME;
  const rawModel = get("model");
  const car = rawModel ? carLabel(rawMake, rawModel) : null;
  const colour = get("colour");

  let productType = get("productType");
  const isBike = /\b(bike|scooter|two[\s-]*wheeler)\b/i.test(`${productType} ${get("title")}`);
  if (!productType) productType = isBike ? "Bike Body Cover" : "Car Body Cover";

  let title = get("title").replace(/\\?\[\s*(car|bike|vehicle)\s*model\s*\\?\]/gi, car?.label ?? "").replace(/\s+/g, " ").trim();
  if (!title) title = `${maker} ${productType}${car ? ` for ${car.label}` : ""}${colour ? ` — ${colour}` : ""}`;
  else {
    if (/^your brand\b/i.test(title)) title = title.replace(/^your brand/i, maker);
    // Colours of one car would otherwise share a title.
    if (colour && !norm(title).includes(norm(colour))) title = `${title} — ${colour}`;
  }

  // The SKU is the key a later upload updates by. Without one, a stable SKU is made from the row.
  let sku = get("sku").toUpperCase().replace(/\s+/g, "-");
  if (!sku) {
    if (!car && !get("title")) errors.push("No SKU, title or car model.");
    sku = slugify(`${productType} ${car?.label ?? title} ${colour}`).toUpperCase().slice(0, 60);
    warnings.push(`No SKU: using ${sku}.`);
  }
  if (sku.length > 64) errors.push("SKU is longer than 64 characters.");

  const price = money(get("price"));
  const mrpRaw = money(get("mrp"));
  if (price === "bad") errors.push(`Price "${get("price")}" is not a number.`);
  if (mrpRaw === "bad") errors.push(`MRP "${get("mrp")}" is not a number.`);
  const p = price === "bad" ? null : price;
  const mrp = mrpRaw === "bad" ? null : (mrpRaw ?? p);
  if (p !== null && mrp !== null && p > mrp) errors.push(`Price ₹${p} is above the MRP ₹${mrp}.`);
  if (p === null && price !== "bad") warnings.push("No price: shows as Price on request.");

  const stockText = get("stock");
  let stock: number | null = null;
  if (stockText) {
    const n = Number(stockText.replace(/,/g, ""));
    if (!Number.isInteger(n) || n < 0) errors.push(`Stock "${stockText}" is not a whole number.`);
    else stock = n;
  }

  const shelf = shelve(productType, title, get("department"), get("group"));
  if (typeof shelf === "string") errors.push(shelf);

  const highlights: { n: number; v: string }[] = [];
  const specs: { label: string; value: string }[] = [];
  const imageUrls: string[] = [];
  for (const h of headers) {
    const v = (row[h.raw] ?? "").trim();
    if (!v || placeholder(v)) continue;
    const b = BULLET.exec(h.key);
    if (b) highlights.push({ n: Number(b[2]), v });
    else if (IMAGE.test(h.key)) imageUrls.push(...v.split(/[\s,|]+/).filter((u) => /^https?:\/\//i.test(u)));
    else if (SPEC_COLUMNS[h.key] && !specs.some((s) => s.label === SPEC_COLUMNS[h.key])) specs.push({ label: SPEC_COLUMNS[h.key], value: v.slice(0, 200) });
  }
  if (colour && !specs.some((s) => s.label === "Colour")) specs.unshift({ label: "Colour", value: colour });

  const vehicle = car ? findVehicle(car.make, car.model) : undefined;
  if (car && !vehicle) warnings.push(`"${car.label}" is not in the site's car list, so it won't show on a car page.`);

  const familyKey = get("family");
  const familyName = get("familyName") || (familyKey && !/^[A-Z0-9_-]+$/.test(familyKey) ? familyKey : `${maker} ${productType}`);
  const variant = car || colour || familyKey ? { family: slugify(familyKey || `${maker} ${productType}`), familyName, car: car?.label ?? null, colour: colour || null } : null;

  return {
    line,
    make: car?.make ?? rawMake,
    model: rawModel,
    imageUrls: [...new Set(imageUrls)].slice(0, MAX_PHOTOS),
    errors,
    warnings,
    input: {
      sku,
      brand,
      title: title.slice(0, 200),
      department: typeof shelf === "string" ? "covers-guards" : shelf.department,
      group: typeof shelf === "string" ? "exterior" : shelf.group,
      sub: typeof shelf === "string" ? productType : shelf.sub,
      price: p,
      mrp,
      stock,
      summary: get("description").slice(0, 4000) || null,
      highlights: highlights.sort((a, b) => a.n - b.n).map((x) => x.v.slice(0, 300)).slice(0, 8),
      specs: specs.slice(0, 20),
      fitment: vehicle ? [vehicle.slug] : [],
      warranty: get("warranty") || null,
      keywords: [get("keywords"), car?.label, colour, productType].filter(Boolean).join(" ").toLowerCase().slice(0, 1000),
      variant,
    },
  };
}

/** Maps a whole sheet (rows as header → text). Empty rows are skipped. */
export function mapSheet(rows: Record<string, string>[], rawHeaders: string[]): ImportRow[] {
  const headers = rawHeaders.map((raw) => ({ raw, key: norm(raw) })).filter((h) => h.key);
  const out: ImportRow[] = [];
  rows.forEach((row, i) => {
    if (!Object.values(row).some((v) => v && v.trim())) return;
    out.push(mapRow(row, headers, i + 2));
  });
  const seen = new Map<string, number>();
  for (const r of out) {
    const k = r.input.sku.toLowerCase();
    if (seen.has(k)) r.errors.push(`Same SKU as row ${seen.get(k)}.`);
    else seen.set(k, r.line);
  }
  return out;
}

/* ------------------------------------------------------------------ photos */

/** A photo picked from a folder in the browser, by its path inside the chosen folder. */
export type PhotoPath = { path: string };

const IMAGE_FILE = /\.(jpe?g|png|webp)$/i;

/**
 * The photos in a chosen folder that belong to a row, best first:
 *   1. a folder or file named after the row's SKU;
 *   2. otherwise a folder named after the car ("Hyundai Creta" or "Creta"), inside the row's colour
 *      folder when the folders are split by colour ("Black Cover/Hyundai Creta/1.png");
 *   3. then photos lying directly in the row's colour folder, shared by every car of that colour;
 *   4. if there are none of these, photos in a folder named after the listing ("Accufit 7D Mats", or its Parent SKU),
 *      shared by every car it is made for.
 * Within each, files sort by name (img 1, img 2, img 10).
 */
export function photosFor<T extends PhotoPath>(row: ImportRow, files: T[], colours: string[]): T[] {
  const images = files.filter((f) => IMAGE_FILE.test(f.path) && !f.path.split("/").some((s) => s.startsWith(".")));
  const byName = (a: T, b: T) => a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: "base" });
  const dirs = (f: T) => f.path.split("/").slice(0, -1).map(norm);
  const base = (f: T) => norm(f.path.split("/").pop()!.replace(/\.[^.]+$/, ""));

  const sku = norm(row.input.sku);
  const bySku = images.filter((f) => dirs(f).includes(sku) || base(f) === sku || base(f).startsWith(`${sku}`) && /^\d*$/.test(base(f).slice(sku.length)));
  if (bySku.length) return bySku.sort(byName).slice(0, MAX_PHOTOS);

  // A colour is matched by its first word, so "Jungle Camo" finds the folder "Jungle Car Cover".
  const key = (c: string) => norm(c.trim().split(/\s+/)[0] ?? "");
  const colourKeys = [...new Set(colours.map(key).filter(Boolean))];
  const mine = key(row.input.variant?.colour ?? "");
  /** The colour a path is filed under (a folder whose name contains a known colour), or "". */
  const colourOf = (f: T) => {
    for (const d of dirs(f)) {
      const hit = colourKeys.find((c) => d.includes(c));
      if (hit) return hit;
    }
    return "";
  };
  const inMyColour = (f: T) => !mine || !colourOf(f) || colourOf(f) === mine;

  const carNames = [norm(`${row.make} ${row.model}`), norm(row.model)].filter(Boolean);
  const isCarDir = (d: string) => carNames.includes(d);
  const forCar = images.filter((f) => inMyColour(f) && dirs(f).some(isCarDir));
  const shared = mine ? images.filter((f) => colourOf(f) === mine && norm(f.path.split("/").at(-2) ?? "").includes(mine)) : [];
  const own = [...forCar.sort(byName), ...shared.sort(byName)];
  if (own.length) return own.slice(0, MAX_PHOTOS);
  const listing = [row.input.variant?.family, row.input.variant?.familyName].map((x) => norm(x ?? "")).filter(Boolean);
  return images.filter((f) => inMyColour(f) && listing.includes(norm(f.path.split("/").at(-2) ?? ""))).sort(byName).slice(0, MAX_PHOTOS);
}

/** A Google Drive share link ("…/file/d/ID/view") as a direct download link; other URLs unchanged. */
export function directImageUrl(url: string): string {
  const m = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([A-Za-z0-9_-]{10,})/.exec(url);
  return m ? `https://drive.google.com/uc?export=download&id=${m[1]}` : url;
}
