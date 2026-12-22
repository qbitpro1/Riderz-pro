/**
 * SELLER CATALOGUE IMPORT: ONE PRODUCT, AND A SHEET OF THEM
 *
 * A seller adds many products at once, as an Excel/CSV sheet (one row per product, with an optional
 * folder of photos) or as JSON. Both end in the same product object, `importItemSchema`, which the
 * server turns into a product (src/lib/server/vendor-import.ts).
 *
 * The sheet is read on the server (src/lib/server/sheet.ts) and mapped here, in the browser, so the
 * seller sees every row before anything is saved: what is wrong with it, whether it goes to review
 * or stays a draft, which option of which listing it is and which photos it gets.
 *
 * Client-safe: no server imports.
 */

import { z } from "@/lib/zod";
import { ALL_MODELS } from "@/lib/data/vehicles";
import { DEPARTMENTS, placeSub, type DepartmentSlug } from "@/lib/data/taxonomy";
import { directImageUrl, norm } from "@/lib/catalog/listing-import";
import { GST_RATES, PART_TYPES, type PartType, type VendorVariant } from "./types";
import { groupExists, productContentSchema, slugify, variantSchema } from "./validators";

/** Products per upload request (the sheet is sent in parts of `SHEET_CHUNK`). */
export const IMPORT_MAX_PRODUCTS = 200;
/** Product rows one sheet may hold. */
export const SHEET_MAX_ROWS = 500;
export const SHEET_CHUNK = 50;
/** Products per request when some have photo links: the server downloads those before it answers. */
export const LINK_CHUNK = 8;
export const MAX_IMAGES_PER_PRODUCT = 8;

/* ---------------------------------------------------------------- cars */

const MODEL_SLUGS = new Set(ALL_MODELS.map((m) => m.slug));

/**
 * The vehicle-catalogue slug for a car as a seller writes it: "creta", "Creta", "Hyundai Creta" or "Maruti Swift".
 * "universal" (or "all") means it fits every car. Null when the car is not in the catalogue.
 */
export function carSlug(name: string): string | null {
  const lower = name.trim().toLowerCase();
  if (!lower) return null;
  if (lower === "universal" || lower === "all" || lower === "all cars") return "universal";
  if (MODEL_SLUGS.has(lower)) return lower;
  const n = norm(lower);
  // "Maruti Swift" as well as "Maruti Suzuki Swift": the make's first word is enough.
  const hit = ALL_MODELS.find(
    (m) => norm(m.slug) === n || norm(m.name) === n || norm(`${m.brand} ${m.name}`) === n || norm(`${m.brand.split(/[\s-]/)[0]} ${m.name}`) === n,
  );
  return hit?.slug ?? null;
}

/* ------------------------------------------------------------- product */

const text = (max: number) => z.string().trim().max(max);
const num = z.union([z.number(), z.string().trim().regex(/^\d+(\.\d+)?$/, "Use a number").transform(Number)]);
const intIn = (min: number, max: number) => num.transform((n) => Math.round(n)).pipe(z.number().int().min(min).max(max));

/** One product as a seller writes it. Only title and price are required. */
export const importItemSchema = z
  .object({
    title: text(120).min(1, "Title is required"),
    /** Optional: left out, the server makes one from the title. */
    sku: text(40)
      .regex(/^[A-Za-z0-9._/-]*$/, "SKU: use letters, numbers and . _ / - only")
      .optional(),
    price: intIn(1, 10_000_000),
    mrp: intIn(1, 10_000_000).optional(),
    stock: intIn(0, 100_000).default(0),
    lowStockAt: intIn(0, 10_000).default(5),
    brand: text(60).optional(),
    /** A department slug (e.g. "interior") with `group`, or just a category name in `category`. */
    department: text(40).optional(),
    group: text(60).optional(),
    category: text(80).optional(),
    partType: z.enum(PART_TYPES).default("aftermarket"),
    hsn: text(8).regex(/^[0-9]{4}([0-9]{2}){0,2}$/, "HSN codes are 4, 6 or 8 digits").optional(),
    gstRate: num.refine((r) => (GST_RATES as readonly number[]).includes(r), `GST rate must be one of ${GST_RATES.join(", ")}`).default(18),
    warrantyMonths: intIn(0, 120).optional(),
    summary: text(1500).optional(),
    description: text(1500).optional(),
    highlights: z.array(text(140)).max(8).default([]),
    /** `[{ "label": "Storage", "value": "256 GB" }]` or `{ "Storage": "256 GB" }`. */
    specs: z
      .union([
        z.array(z.object({ label: text(40), value: text(120) })),
        z.record(z.string(), z.union([z.string(), z.number()])).transform((o) =>
          Object.entries(o).map(([label, value]) => ({ label: label.trim().slice(0, 40), value: String(value).trim().slice(0, 120) })),
        ),
      ])
      .default([]),
    /** Car models ("creta" or "Hyundai Creta"), or ["universal"] (the default). */
    fitment: z.array(text(60).min(1)).max(60).default(["universal"]),
    /** https photo links, or ids of photos already uploaded in the portal. */
    images: z.array(text(2000).min(1)).max(MAX_IMAGES_PER_PRODUCT).default([]),
    /**
     * One option of a listing: rows with the same `listing` show on the website as one product with
     * colour, size and car-model pickers. Each row needs at least one of colour, size or car.
     */
    listing: text(80).min(2, "Use at least 2 characters").optional(),
    colour: text(40).optional(),
    size: text(40).optional(),
    car: text(60).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.mrp !== undefined && v.price > v.mrp) ctx.addIssue({ code: "custom", path: ["price"], message: "Selling price cannot be above MRP" });
    v.fitment.forEach((f, i) => {
      if (!carSlug(f)) ctx.addIssue({ code: "custom", path: ["fitment", i], message: `"${f}" is not a car model we know. Use a name such as Hyundai Creta, or universal` });
    });
    if (v.car) {
      const car = carSlug(v.car);
      if (!car || car === "universal") ctx.addIssue({ code: "custom", path: ["car"], message: `"${v.car}" is not a car model we know. Use a name such as Hyundai Creta` });
    }
    if (!v.listing && (v.colour || v.size || v.car)) {
      ctx.addIssue({ code: "custom", path: ["listing"], message: "Give the listing these options belong to (the same name on every option)" });
    }
    if (v.listing && !v.colour && !v.size && !v.car) {
      ctx.addIssue({ code: "custom", path: ["colour"], message: "Give this option a colour, size or car model" });
    }
  })
  .transform((v) => {
    const car = v.car ? carSlug(v.car) : null;
    let fitment = [...new Set(v.fitment.map(carSlug).filter((f): f is string => f !== null))];
    // An option for one car fits that car; a product that lists cars is not also universal.
    if (car && car !== "universal" && !fitment.includes(car)) fitment.push(car);
    if (fitment.length > 1) fitment = fitment.filter((f) => f !== "universal");
    return { ...v, car: car === "universal" ? null : car, fitment: fitment.length ? fitment : ["universal"] };
  });

export type ImportItem = z.output<typeof importItemSchema>;

/** Where a product goes in the shop: its department and group. */
export function placement(item: Pick<ImportItem, "department" | "group" | "category">): { department: DepartmentSlug; groupSlug: string } {
  const dept = DEPARTMENTS.find((d) => d.slug === item.department?.toLowerCase() || d.name.toLowerCase() === item.department?.toLowerCase());
  if (dept && item.group) {
    const g = dept.groups.find((x) => x.slug === item.group!.toLowerCase() || x.name.toLowerCase() === item.group!.toLowerCase());
    if (g && groupExists(dept.slug, g.slug)) return { department: dept.slug, groupSlug: g.slug };
  }
  const label = (item.category ?? item.group ?? "").trim().toLowerCase();
  if (label) {
    for (const d of dept ? [dept] : DEPARTMENTS) {
      const g = d.groups.find((x) => x.slug === label || x.name.toLowerCase() === label);
      if (g) return { department: d.slug, groupSlug: g.slug };
    }
    const placed = placeSub(label);
    if (!dept || placed.department === dept.slug) return { department: placed.department, groupSlug: placed.group };
  }
  if (dept) {
    const more = dept.groups.find((g) => g.slug === "more") ?? dept.groups[0];
    return { department: dept.slug, groupSlug: more.slug };
  }
  return { department: "accessories", groupSlug: "more" };
}

/** The product's content as the server saves it. `images` are stored photo ids. */
export type ImportContent = {
  title: string;
  brand: string;
  department: DepartmentSlug;
  groupSlug: string;
  partType: PartType;
  hsn: string | null;
  gstRate: number;
  warrantyMonths: number | null;
  summary: string | null;
  highlights: string[];
  specs: { label: string; value: string }[];
  fitment: string[];
  images: string[];
  variant: VendorVariant | null;
};

export function importContent(item: ImportItem, storeName: string | null, images: string[]): ImportContent {
  const { department, groupSlug } = placement(item);
  const variant = item.listing ? variantSchema.safeParse({ listing: item.listing, colour: item.colour ?? null, size: item.size ?? null, car: item.car }) : null;
  return {
    title: item.title,
    brand: item.brand || storeName || "Unbranded",
    department,
    groupSlug,
    partType: item.partType,
    hsn: item.hsn ?? null,
    gstRate: item.gstRate,
    warrantyMonths: item.warrantyMonths ?? null,
    summary: item.summary || item.description || null,
    highlights: item.highlights.filter(Boolean),
    specs: item.specs.filter((s) => s.label && s.value),
    fitment: item.fitment,
    images,
    variant: variant?.success ? variant.data : null,
  };
}

/** Why a product with this content can't go to review yet (it is then kept as a draft), or null. */
export function draftReason(content: ImportContent): string | null {
  const done = productContentSchema.safeParse(content);
  return done.success ? null : firstIssue(done.error);
}

/** The first problem, as "field: message". A field that is simply missing from the row says "Required". */
export function firstIssue(err: z.ZodError, row?: unknown, label?: (field: string) => string): string {
  const i = err.issues[0];
  if (!i) return "Some details need fixing.";
  const value = i.path.reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<PropertyKey, unknown>)[k as PropertyKey] : undefined), row);
  const message = row !== undefined && i.code === "invalid_type" && i.path.length > 0 && value === undefined ? "Required" : i.message;
  // With `label`, the column the field came from ("Fits", not "fitment.2").
  const field = !i.path.length ? "product" : label ? label(String(i.path[0])) : i.path.join(".");
  return `${field}: ${message}`;
}

/* ---------------------------------------------------------------- sheet */

type Field =
  | "title" | "sku" | "price" | "mrp" | "stock" | "lowStockAt" | "brand" | "category" | "department" | "group" | "partType"
  | "hsn" | "gstRate" | "warrantyMonths" | "summary" | "highlights" | "specs" | "fitment" | "photos" | "listing" | "colour" | "size" | "car";

type Column = { field: Field; header: string; aliases: string[]; hint: string };

/** The template's columns, in order. Headers are matched loosely ("Selling price (₹)", "selling price"). */
export const SHEET_COLUMNS: Column[] = [
  { field: "title", header: "Title", aliases: ["title", "product", "productname", "name", "itemname"], hint: "Required. The product's name." },
  { field: "sku", header: "SKU", aliases: ["sku", "skucode", "itemcode", "code", "partno", "partnumber"], hint: "Your code for it. Left blank, we make one from the title." },
  { field: "price", header: "Price", aliases: ["price", "sellingprice", "saleprice", "offerprice", "yourprice"], hint: "Required. Whole rupees, including GST." },
  { field: "mrp", header: "MRP", aliases: ["mrp", "maximumretailprice", "listprice"], hint: "Left blank, the price." },
  { field: "stock", header: "Stock", aliases: ["stock", "qty", "quantity", "stockqty", "inventory"], hint: "How many you have (blank = 0)." },
  { field: "lowStockAt", header: "Low stock at", aliases: ["lowstockat", "lowstock", "lowstockalert", "reorderlevel"], hint: "Warn me at this many (blank = 5)." },
  { field: "brand", header: "Brand", aliases: ["brand", "brandname"], hint: "Blank = your store name." },
  { field: "category", header: "Category", aliases: ["category", "productcategory", "producttype", "subcategory"], hint: 'Such as "Seat covers" or "Floor mats".' },
  { field: "department", header: "Department", aliases: ["department", "dept"], hint: "Optional, with Group (see the list)." },
  { field: "group", header: "Group", aliases: ["group", "categorygroup"], hint: "Optional, a group of the department." },
  { field: "partType", header: "Part type", aliases: ["parttype"], hint: "aftermarket (default), oem or genuine." },
  { field: "hsn", header: "HSN", aliases: ["hsn", "hsncode", "hsnsac"], hint: "4, 6 or 8 digits." },
  { field: "gstRate", header: "GST %", aliases: ["gst", "gstrate", "gstpercent", "gstpct", "tax", "taxrate"], hint: "0, 5, 12, 18 or 28 (blank = 18)." },
  { field: "warrantyMonths", header: "Warranty months", aliases: ["warrantymonths", "warranty", "warrantyinmonths"], hint: "In months." },
  { field: "summary", header: "Description", aliases: ["description", "summary", "productdescription", "about"], hint: "A few lines about it." },
  { field: "highlights", header: "Highlights", aliases: ["highlights", "features", "keyfeatures", "bulletpoints"], hint: "Up to 8, separated by |" },
  { field: "specs", header: "Specs", aliases: ["specs", "specifications", "spec"], hint: "Label: value pairs separated by |, e.g. Material: PU leather | Pieces: 5" },
  { field: "fitment", header: "Fits", aliases: ["fits", "fitment", "fitsmodels", "compatiblemodels", "compatiblecars", "vehicles", "carmodels"], hint: "Car models separated by commas (Hyundai Creta, Maruti Swift), or universal (blank = universal)." },
  { field: "photos", header: "Photos", aliases: ["photos", "photo", "images", "image", "imageurl", "imageurls", "photourls", "photofiles"], hint: "Photo file names from your photos folder, or https links, separated by commas. Blank: photos in a folder (or named) after the SKU." },
  { field: "listing", header: "Listing", aliases: ["listing", "listingname", "parent", "parentsku", "productgroup", "variantgroup"], hint: "Options: rows with the same listing name show as one product with pickers." },
  { field: "colour", header: "Colour", aliases: ["colour", "color", "colourname", "colorname"], hint: "This option's colour." },
  { field: "size", header: "Size", aliases: ["size", "sizename"], hint: "This option's size." },
  { field: "car", header: "Car model", aliases: ["carmodel", "car", "vehiclemodel", "optioncar", "model"], hint: "This option's car model (it is added to Fits)." },
];

const COLUMN_BY_ALIAS = new Map(SHEET_COLUMNS.flatMap((c) => c.aliases.map((a) => [a, c] as const)));
const HEADER_OF = new Map<string, string>([
  ...SHEET_COLUMNS.map((c) => [c.field, c.header] as const),
  ["images", "Photos"],
  ["description", "Description"],
]);
/** "price: …" as "Price: …", in the sheet's words. */
const columnLabel = (field: string) => HEADER_OF.get(field) ?? field;

/** Matches a header by its letters and digits; a trailing unit such as "(₹)" or "(%)" is ignored. */
function columnFor(header: string): Column | undefined {
  const key = norm(header.replace(/\(.*?\)/g, ""));
  return COLUMN_BY_ALIAS.get(key) ?? COLUMN_BY_ALIAS.get(norm(header));
}

/** One product row of the sheet, mapped. */
export type SheetProduct = {
  /** The row's number in the sheet (the header is row 1). */
  line: number;
  /** What is sent to the server for this row; photo ids from the folder are added to `images`. */
  product: Record<string, unknown>;
  /** Photo file names the row names, to be found in the photos folder. */
  photoNames: string[];
  /** The row as checked; null when it has errors. */
  item: ImportItem | null;
  /** Problems that keep the row out. */
  errors: string[];
  /** Notes that don't: a spec without a value, say. */
  warnings: string[];
};

export type MappedSheet = {
  products: SheetProduct[];
  /** Columns the sheet has that are not used. */
  ignored: string[];
  /** A problem with the whole sheet (no Title column, too many rows), or null. */
  problem: string | null;
};

const split = (v: string, by: RegExp) =>
  v
    .split(by)
    .map((s) => s.trim())
    .filter(Boolean);

/** "₹2,499.00" → "2499.00"; anything without a number is kept, and rejected with a message. */
function numberText(v: string): string {
  const m = /\d+(\.\d+)?/.exec(v.replace(/,/g, ""));
  return m ? m[0] : v;
}

const URL_LIKE = /^https?:\/\//i;

/** Maps the rows of a sheet (as read by the server) to products, each checked on its own. */
export function mapSheet(headers: string[], rows: Record<string, string>[], existingSkus: string[] = []): MappedSheet {
  const columns = new Map<string, Column>();
  const taken = new Set<Field>();
  const ignored: string[] = [];
  for (const h of headers) {
    const c = columnFor(h);
    if (c && !taken.has(c.field)) {
      columns.set(h, c);
      taken.add(c.field);
    } else ignored.push(h);
  }
  const missing = (["title", "price"] as const).filter((f) => !taken.has(f)).map(columnLabel);
  if (missing.length) {
    return { products: [], ignored, problem: `The sheet needs a ${missing.join(" and a ")} column. Download the template to see the columns.` };
  }

  const filled = rows.map((r, i) => ({ r, line: i + 2 })).filter(({ r }) => Object.values(r).some((v) => v.trim()));
  if (filled.length === 0) return { products: [], ignored, problem: "The sheet has no product rows under the header." };
  if (filled.length > SHEET_MAX_ROWS) {
    return { products: [], ignored, problem: `At most ${SHEET_MAX_ROWS} products per sheet; this one has ${filled.length}. Split it into smaller sheets.` };
  }

  const products = filled.map(({ r, line }) => mapRow(r, line, columns));

  // Within the sheet: an SKU once, an option of a listing once. Against the store: SKUs not already used.
  const have = new Set(existingSkus.map((s) => s.toLowerCase()));
  const skus = new Map<string, number>();
  const options = new Map<string, number>();
  for (const p of products) {
    if (!p.item) continue;
    const sku = p.item.sku?.toLowerCase();
    if (sku) {
      if (have.has(sku)) p.errors.push(`SKU ${p.item.sku} is already one of your products. Change it, or edit that product instead.`);
      else if (skus.has(sku)) p.errors.push(`Same SKU as row ${skus.get(sku)}.`);
      else skus.set(sku, p.line);
    }
    if (p.item.listing) {
      const key = [slugify(p.item.listing), p.item.colour?.toLowerCase() ?? "", p.item.size?.toLowerCase() ?? "", p.item.car ?? ""].join("|");
      if (options.has(key)) p.errors.push(`Same listing, colour, size and car as row ${options.get(key)}: each option needs its own combination.`);
      else options.set(key, p.line);
    }
    if (p.errors.length) p.item = null;
  }
  return { products, ignored, problem: null };
}

function mapRow(row: Record<string, string>, line: number, columns: Map<string, Column>): SheetProduct {
  const product: Record<string, unknown> = {};
  const photoNames: string[] = [];
  const warnings: string[] = [];
  for (const [header, col] of columns) {
    const v = (row[header] ?? "").trim();
    if (!v) continue;
    switch (col.field) {
      case "price":
      case "mrp":
      case "stock":
      case "lowStockAt":
      case "gstRate":
      case "warrantyMonths":
        product[col.field] = numberText(v);
        break;
      case "partType":
        product.partType = v.toLowerCase();
        break;
      case "highlights":
        product.highlights = split(v, /\s*[|\n]\s*/).slice(0, 8);
        break;
      case "specs": {
        const specs: { label: string; value: string }[] = [];
        for (const pair of split(v, /\s*[|\n]\s*/)) {
          const at = pair.indexOf(":");
          if (at > 0 && pair.slice(at + 1).trim()) specs.push({ label: pair.slice(0, at).trim(), value: pair.slice(at + 1).trim() });
          else warnings.push(`Spec "${pair}" left out: write it as Label: value.`);
        }
        product.specs = specs.slice(0, 20);
        break;
      }
      case "fitment":
        product.fitment = split(v, /\s*[,;|\n]\s*/);
        break;
      case "photos": {
        const links: string[] = [];
        for (const p of split(v, /\s*[,;|\n]\s*/)) {
          if (URL_LIKE.test(p)) links.push(directImageUrl(p));
          else photoNames.push(p);
        }
        if (links.length) product.images = links;
        break;
      }
      default:
        product[col.field] = v;
    }
  }
  const parsed = importItemSchema.safeParse(product);
  if (!parsed.success) {
    const errors = [...new Set(parsed.error.issues.map((i) => firstIssue(new z.ZodError([i]), product, columnLabel)))];
    return { line, product, photoNames, item: null, errors, warnings };
  }
  return { line, product, photoNames, item: parsed.data, errors: [], warnings };
}

/* --------------------------------------------------------------- photos */

/** A photo picked in the browser, by its path inside the chosen folder ("Photos/SC-01/1.jpg"). */
export type PhotoPath = { path: string };

const IMAGE_FILE = /\.(jpe?g|png|webp)$/i;
const baseName = (path: string) => path.split("/").pop() ?? path;
const stem = (path: string) => norm(baseName(path).replace(/\.[^.]+$/, ""));

/**
 * The photos in a chosen folder for a row, in order, and the names it gives that aren't there.
 * A row that names its photos gets those ("1.jpg" or "SC-01/1.jpg"; ".jpg" may be left off). A row
 * that names none gets the photos in a folder named after its SKU, or named after it (SC-01.jpg,
 * SC-01-2.jpg), sorted by name.
 */
export function photosFor<T extends PhotoPath>(p: SheetProduct, files: T[]): { photos: T[]; missing: string[] } {
  const images = files.filter((f) => IMAGE_FILE.test(f.path) && !f.path.split("/").some((s) => s.startsWith(".")));
  const room = MAX_IMAGES_PER_PRODUCT - ((p.product.images as string[] | undefined)?.length ?? 0);
  if (p.photoNames.length) {
    const photos: T[] = [];
    const missing: string[] = [];
    for (const name of p.photoNames) {
      const want = name.replace(/\\/g, "/").toLowerCase();
      const hit =
        images.find((f) => f.path.toLowerCase() === want || f.path.toLowerCase().endsWith(`/${want}`)) ??
        images.find((f) => stem(f.path) === norm(want.replace(/\.(jpe?g|png|webp)$/i, "")) && !want.includes("/"));
      if (hit) {
        if (!photos.includes(hit)) photos.push(hit);
      } else missing.push(name);
    }
    return { photos: photos.slice(0, Math.max(0, room)), missing };
  }
  const sku = norm(p.item?.sku ?? "");
  if (!sku) return { photos: [], missing: [] };
  const dirs = (f: T) => f.path.split("/").slice(0, -1).map(norm);
  const named = (f: T) => {
    const s = stem(f.path);
    return s === sku || (s.startsWith(sku) && /^\d+$/.test(s.slice(sku.length)));
  };
  const byName = (a: T, b: T) => a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: "base" });
  const photos = images.filter((f) => dirs(f).includes(sku) || named(f)).sort(byName);
  return { photos: photos.slice(0, Math.max(0, room)), missing: [] };
}

/* ------------------------------------------------------------- template */

const EXAMPLES: Partial<Record<Field, string>>[] = [
  {
    title: "Universal 3D Car Floor Mats", sku: "MAT-3D-UNI", price: "2499", mrp: "3499", stock: "25", brand: "", category: "Floor mats",
    hsn: "5705", gstRate: "12", warrantyMonths: "6", summary: "Raised-edge mats that hold dirt and water.", highlights: "Raised edges | Washable",
    specs: "Material: TPE | Pieces: 5", fitment: "universal", photos: "MAT-3D-UNI.jpg",
  },
  {
    title: "Leatherette Seat Cover, Black, Hyundai Creta", sku: "SC-LTH-BLK-CRETA", price: "6999", mrp: "8999", stock: "6", category: "Seat covers",
    hsn: "9401", gstRate: "18", warrantyMonths: "12", highlights: "Custom fit | Airbag safe", specs: "Material: PU leather",
    listing: "Leatherette Seat Cover", colour: "Black", car: "Hyundai Creta",
  },
  {
    title: "Leatherette Seat Cover, Beige, Maruti Swift", sku: "SC-LTH-BEI-SWIFT", price: "6499", mrp: "8499", stock: "4", category: "Seat covers",
    hsn: "9401", gstRate: "18", warrantyMonths: "12", highlights: "Custom fit | Airbag safe", specs: "Material: PU leather",
    listing: "Leatherette Seat Cover", colour: "Beige", car: "Maruti Swift",
  },
];

const csvCell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** The template as CSV (Excel and Google Sheets open it): the columns and three example rows. */
export function templateCsv(): string {
  const lines = [SHEET_COLUMNS.map((c) => c.header), ...EXAMPLES.map((e) => SHEET_COLUMNS.map((c) => e[c.field] ?? ""))];
  return "\uFEFF" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
