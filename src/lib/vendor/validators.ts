/**
 * VENDOR VALIDATION
 *
 * Format checks for Indian business identifiers and the zod schemas every
 * vendor API route parses its input with. The same schemas run in the browser
 * (instant feedback) and on the server (the only check that counts).
 *
 * These are FORMAT checks: a GSTIN with a valid checksum is not proof the
 * business is registered. The admin KYC review verifies documents by hand.
 *
 * No secrets, no database: client components may import this file. It brings zod (90 KB) along, so
 * pages for shoppers take what needs no schema from ./formats.
 */

import { z } from "@/lib/zod";
import { IFSC_RE, INDIAN_STATES, MOBILE_RE, PAN_RE, PINCODE_RE, gstinProblem, normaliseId, normaliseMobile } from "./formats";
import { DEPARTMENTS, type DepartmentSlug } from "@/lib/data/taxonomy";
import {
  BRAND_AUTH_TYPES,
  BUSINESS_TYPES,
  DOCUMENT_KINDS,
  GST_RATES,
  ID_TYPES,
  type GstRate,
  PART_TYPES,
  SELLER_TYPES,
} from "./types";

export * from "./formats";

/* --------------------------------------------------------------- schemas */

// Empty says "is required"; too short says how long it must be ("Full name must be at least 2 characters").
const trimmed = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(Math.min(min, 1), `${label} is required`)
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be ${max} characters or fewer`);

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address").max(254));

export const mobileSchema = z
  .string()
  .transform(normaliseMobile)
  .refine((m) => MOBILE_RE.test(m), "Enter a 10-digit Indian mobile number");

export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(128, "Use 128 characters or fewer")
  .refine((p) => /[A-Za-z]/.test(p) && /[0-9]/.test(p), "Use letters and numbers");

const storeNameSchema = trimmed(3, 60, "Store name");

export const signUpSchema = z.object({
  /** Which sign-up page this is: to sell on the website, or for the Offline Store only. */
  door: z.enum(["seller", "store"]).default("seller"),
  storeName: storeNameSchema,
  fullName: trimmed(2, 80, "Full name"),
  businessType: z.enum(BUSINESS_TYPES),
  /** Where the shop is. */
  city: trimmed(2, 60, "City"),
  email: emailSchema,
  mobile: mobileSchema,
  password: passwordSchema,
  acceptTerms: z.literal(true, { error: "Accept the seller terms to continue" }),
});

export const signInSchema = z.object({
  /** Email or mobile. */
  identifier: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(128),
  /** Which sign-in page this is: online seller, or Offline Store. */
  door: z.enum(["seller", "store"]).default("seller"),
});

export const otpSchema = z.object({
  channel: z.enum(["email", "mobile"]),
  code: z.string().regex(/^[0-9]{6}$/, "Enter the 6-digit code"),
});

const departmentSlugs = DEPARTMENTS.map((d) => d.slug) as [DepartmentSlug, ...DepartmentSlug[]];
export const departmentSchema = z.enum(departmentSlugs);

/** A department + group pair that exists in the taxonomy. */
export function groupExists(department: DepartmentSlug, group: string): boolean {
  return DEPARTMENTS.find((d) => d.slug === department)?.groups.some((g) => g.slug === group) ?? false;
}

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters")
  .max(48)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens");

/** Lowercase, hyphenated, ASCII. */
export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
}

export const taxStepSchema = z
  .object({
    gstExempt: z.boolean(),
    gstin: z.string().nullable(),
    legalName: trimmed(2, 120, "Legal name"),
    tradeName: z.string().trim().max(120).nullable(),
    /** Required when there is no GSTIN; otherwise derived from it. */
    pan: z.string().nullable(),
    idType: z.enum(ID_TYPES),
    idLast4: z.string().trim().regex(/^[A-Z0-9]{4}$/i, "Enter the last 4 characters of the ID"),
  })
  .superRefine((v, ctx) => {
    if (!v.gstExempt) {
      const problem = v.gstin ? gstinProblem(v.gstin) : "GSTIN is required";
      if (problem) ctx.addIssue({ code: "custom", path: ["gstin"], message: problem });
    } else if (!v.pan || !PAN_RE.test(normaliseId(v.pan))) {
      ctx.addIssue({ code: "custom", path: ["pan"], message: "Enter a valid 10-character PAN" });
    }
  });

export const storeStepSchema = z.object({
  storeName: storeNameSchema,
  slug: slugSchema,
  sellerType: z.enum(SELLER_TYPES),
  description: trimmed(20, 600, "Store description"),
  departments: z.array(departmentSchema).min(1, "Pick at least one department").max(8),
  brands: z
    .array(z.object({ name: trimmed(1, 60, "Brand"), authType: z.enum(BRAND_AUTH_TYPES) }))
    .min(1, "Add at least one brand you sell")
    .max(30),
  logoFileId: z.string().nullable(),
  bannerFileId: z.string().nullable(),
});

export const addressSchema = z.object({
  line1: trimmed(3, 120, "Address"),
  line2: z.string().trim().max(120).nullable(),
  city: trimmed(2, 60, "City"),
  state: z.enum(INDIAN_STATES),
  pincode: z.string().trim().regex(PINCODE_RE, "Enter a 6-digit pincode"),
});

export const shippingStepSchema = z.object({
  pickup: addressSchema,
  contactPhone: mobileSchema,
  handlingDays: z.number().int().min(0).max(10),
  shipsTo: z.enum(["pan_india", "own_state"]),
  acceptsReturns: z.boolean(),
  returnWindowDays: z.number().int().min(0).max(30),
});

export const bankStepSchema = z
  .object({
    holderName: trimmed(2, 100, "Account holder name"),
    accountNumber: z.string().regex(/^[0-9]{9,18}$/, "Account numbers are 9 to 18 digits"),
    confirmAccountNumber: z.string(),
    ifsc: z
      .string()
      .transform(normaliseId)
      .refine((v) => IFSC_RE.test(v), "Enter a valid 11-character IFSC"),
  })
  .refine((v) => v.accountNumber === v.confirmAccountNumber, {
    path: ["confirmAccountNumber"],
    message: "Account numbers do not match",
  });

export const documentsStepSchema = z.object({
  files: z
    .array(z.object({ kind: z.enum(DOCUMENT_KINDS), fileId: z.string().min(1), name: trimmed(1, 120, "File name") }))
    .max(10),
  signatoryName: trimmed(2, 100, "Signatory name"),
  acceptAgreement: z.literal(true, { error: "Accept the seller agreement to submit" }),
});

/** Documents an application must include before it can be submitted. */
export function requiredDocuments(gstExempt: boolean): (typeof DOCUMENT_KINDS)[number][] {
  return gstExempt ? ["doc_pan", "doc_cheque"] : ["doc_pan", "doc_gst", "doc_cheque"];
}

/* --------------------------------------------------------------- product */

/**
 * One option of a listing (VendorVariant), as the form sends it: the listing's name and at least one
 * of colour, size or car model. `family` is always made here from the name, never taken from input.
 */
const optionText = z
  .string()
  .trim()
  .max(40, "Use 40 characters or fewer")
  .nullable()
  .optional()
  .transform((v) => (v ? v : null));
export const variantSchema = z
  .object({
    listing: trimmed(2, 80, "Listing name"),
    colour: optionText,
    size: optionText,
    car: z
      .string()
      .trim()
      .max(40)
      .nullable()
      .optional()
      .transform((v) => (v ? v : null)),
  })
  .transform((v) => ({ listing: v.listing, family: slugify(v.listing), colour: v.colour, size: v.size, car: v.car }))
  .refine((v) => v.family.length > 0, { path: ["listing"], message: "Use letters or numbers in the listing name" })
  .refine((v) => v.colour || v.size || v.car, { path: ["colour"], message: "Give this option a colour, size or car model" });

export const productContentSchema = z
  .object({
    title: trimmed(5, 120, "Title"),
    brand: trimmed(1, 60, "Brand"),
    department: departmentSchema,
    groupSlug: z.string().min(1),
    partType: z.enum(PART_TYPES),
    hsn: z
      .string()
      .trim()
      .regex(/^[0-9]{4}([0-9]{2}){0,2}$/, "HSN codes are 4, 6 or 8 digits")
      .nullable(),
    gstRate: z
      .number()
      .refine((r): r is GstRate => (GST_RATES as readonly number[]).includes(r), "Pick a GST rate"),
    warrantyMonths: z.number().int().min(0).max(120).nullable(),
    summary: z.string().trim().max(1500).nullable(),
    highlights: z.array(trimmed(2, 140, "Highlight")).max(8),
    specs: z.array(z.object({ label: trimmed(1, 40, "Spec name"), value: trimmed(1, 120, "Spec value") })).max(20),
    fitment: z.array(z.string().min(1).max(40)).min(1, "Say which vehicles it fits, or choose universal").max(60),
    images: z.array(z.string().min(1)).min(1, "Add at least one photo").max(8),
    variant: variantSchema.nullable().default(null),
  })
  .superRefine((v, ctx) => {
    if (!groupExists(v.department, v.groupSlug)) {
      ctx.addIssue({ code: "custom", path: ["groupSlug"], message: "Pick a category in this department" });
    }
    if (v.fitment.includes("universal") && v.fitment.length > 1) {
      ctx.addIssue({ code: "custom", path: ["fitment"], message: "Universal products should not list models too" });
    }
    if (v.variant?.car && !v.fitment.includes(v.variant.car)) {
      ctx.addIssue({ code: "custom", path: ["fitment"], message: "An option for one car model should fit that car: add it under Fits" });
    }
  });

export const skuSchema = z
  .string()
  .trim()
  .min(1, "SKU is required")
  .max(40)
  .regex(/^[A-Za-z0-9._/-]+$/, "Use letters, numbers and . _ / - only");

/** A blank SKU on a new product means "make one for me" (the server picks a free one). */
export const skuOrBlankSchema = z
  .string()
  .trim()
  .max(40)
  .regex(/^[A-Za-z0-9._/-]*$/, "Use letters, numbers and . _ / - only")
  .optional()
  .transform((v) => v ?? "");

const commercialFields = {
  /** Optional: blank means the MRP is the selling price. */
  mrp: z.number().int().min(1).max(10_000_000).nullable().optional(),
  price: z.number().int().min(1).max(10_000_000),
  stock: z.number().int().min(0).max(100_000),
  lowStockAt: z.number().int().min(0).max(10_000),
  /** Lowest price Salesman AI may bargain down to on the shop screen. Omitted = unchanged on edit. */
  minPrice: z.number().int().min(1, "Lowest price must be at least ₹1").max(10_000_000).nullable().optional(),
};

const withPriceRules = <T extends { mrp?: number | null; price: number; minPrice?: number | null }>(v: T) => ({ ...v, mrp: v.mrp ?? v.price });

export const productCommercialSchema = z
  .object({ sku: skuSchema, ...commercialFields })
  .transform(withPriceRules)
  .refine((v) => v.price <= v.mrp, { path: ["price"], message: "Selling price cannot be above MRP" })
  .refine((v) => v.minPrice == null || v.minPrice <= v.price, { path: ["minPrice"], message: "Lowest price cannot be above the selling price" });

/** A new product: SKU and MRP may be left blank, so a seller can add a product to their shop screen with just a name, price and stock. */
export const newProductCommercialSchema = z
  .object({ sku: skuOrBlankSchema, ...commercialFields })
  .transform(withPriceRules)
  .refine((v) => v.price <= v.mrp, { path: ["price"], message: "Selling price cannot be above MRP" })
  .refine((v) => v.minPrice == null || v.minPrice <= v.price, { path: ["minPrice"], message: "Lowest price cannot be above the selling price" });

/** Draft products may be saved incomplete; only these fields are required. */
export const productDraftSchema = z.object({
  title: trimmed(1, 120, "Title"),
  sku: skuOrBlankSchema,
});
