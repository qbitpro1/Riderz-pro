/**
 * THE VENDOR CONTRACT
 *
 * Shapes and status values shared by the vendor portal, the admin queues, the
 * API routes and the shop. Types and constants only — nothing secret, no
 * database access — so client components may import this file.
 *
 * The status values must match the CHECK constraints in src/lib/db/migrations.ts.
 */

import type { DepartmentSlug } from "@/lib/data/taxonomy";

/* ---------------------------------------------------------------- vendor */

export const VENDOR_STATUSES = [
  "draft", // signed up (the Offline Store is open), onboarding not submitted
  "submitted", // onboarding submitted, waiting in the KYC queue
  "under_review", // an admin has opened the application
  "approved", // products may go on the website and receive online orders
  "changes_requested", // admin flagged sections; vendor edits only those and resubmits
  "rejected", // declined by an admin: shop closed until the seller fixes the application and resubmits
  "suspended", // frozen by an admin: products hidden everywhere, portal read-only
] as const;
export type VendorStatus = (typeof VENDOR_STATUSES)[number];

/**
 * OFFLINE STORE AND WEBSITE ARE SEPARATE ACCOUNTS (`storeOnly`)
 *
 *   Online seller   signs in at /vendor/auth, passes KYC and sells on the Riderzpro website. No shop screen.
 *                   Its panel opens once it is "approved" (session.ts); until then it has its application.
 *   Offline Store   signs in at /offline-store. The shop lists its stock, looks after it and shows it on the
 *                   screen in its own shop from the day it registers, with no approval. It stays "draft" (or
 *                   "suspended") for ever: the database refuses anything else, and the website's own gate
 *                   (LIVE_PRODUCT_WHERE, src/lib/server/vendor-products.ts) wants "approved".
 */
export const OPEN_SHOP_STATUSES = ["draft", "submitted", "under_review", "changes_requested", "approved"] as const satisfies readonly VendorStatus[];
export const isShopOpen = (status: VendorStatus): boolean => (OPEN_SHOP_STATUSES as readonly VendorStatus[]).includes(status);
/** Open, but nothing of it is on the website: an Offline Store, or an online seller whose KYC isn't through. */
export const isOfflineOnly = (status: VendorStatus): boolean => status !== "approved" && isShopOpen(status);

export const BUSINESS_TYPES = ["Individual", "Proprietorship", "Partnership", "Private Limited", "LLP", "Public Limited"] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

export const SELLER_TYPES = ["Manufacturer", "Authorised dealer", "Distributor", "Retailer"] as const;
export type SellerType = (typeof SELLER_TYPES)[number];

export const BRAND_AUTH_TYPES = ["Own brand", "Authorised", "Unbranded"] as const;
export type BrandAuthType = (typeof BRAND_AUTH_TYPES)[number];

export const ID_TYPES = ["PAN", "Passport", "Voter ID", "Driving licence"] as const;
export type IdType = (typeof ID_TYPES)[number];

export const VENDOR_TIERS = ["standard", "gold", "platinum"] as const;
export type VendorTier = (typeof VENDOR_TIERS)[number];

/** The six onboarding steps, in order. `id` is used for "changes requested" flags. */
export const ONBOARDING_STEPS = [
  { step: 1, id: "account", title: "Account" },
  { step: 2, id: "tax", title: "Tax details" },
  { step: 3, id: "store", title: "Store" },
  { step: 4, id: "shipping", title: "Shipping & pickup" },
  { step: 5, id: "bank", title: "Bank details" },
  { step: 6, id: "documents", title: "Documents & review" },
] as const;
export type OnboardingSectionId = (typeof ONBOARDING_STEPS)[number]["id"];

/** Non-secret onboarding answers, stored as JSON on the vendor row. */
export type VendorOnboarding = {
  tax?: {
    gstExempt: boolean;
    gstin: string | null;
    legalName: string;
    tradeName: string | null;
    /** Derived from the GSTIN when there is one; otherwise typed. Stored sealed — only last 4 here. */
    panLast4: string;
    idType: IdType;
    idLast4: string;
  };
  store?: {
    storeName: string;
    slug: string;
    sellerType: SellerType;
    description: string;
    departments: DepartmentSlug[];
    brands: { name: string; authType: BrandAuthType }[];
    logoFileId: string | null;
    bannerFileId: string | null;
  };
  shipping?: {
    pickup: { line1: string; line2: string | null; city: string; state: string; pincode: string };
    contactPhone: string;
    /** Working days from order to dispatch. */
    handlingDays: number;
    shipsTo: "pan_india" | "own_state";
    acceptsReturns: boolean;
    returnWindowDays: number;
  };
  bank?: {
    holderName: string;
    accountLast4: string;
    ifsc: string;
  };
  documents?: {
    files: { kind: DocumentKind; fileId: string; name: string }[];
    agreement: { signatoryName: string; acceptedAt: string };
  };
};

export const DOCUMENT_KINDS = ["doc_pan", "doc_gst", "doc_cheque", "doc_trade_license", "doc_brand_auth"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const DOCUMENT_LABELS: Record<DocumentKind, string> = {
  doc_pan: "PAN card",
  doc_gst: "GST registration certificate",
  doc_cheque: "Cancelled cheque",
  doc_trade_license: "Trade licence / shop establishment",
  doc_brand_auth: "Brand authorisation letter",
};

export type ChangesRequested = {
  sections: OnboardingSectionId[];
  note: string;
  requestedAt: string;
};

/** What the vendor's own browser sees about their account. Never contains secrets. */
export type VendorSelf = {
  id: string;
  email: string;
  mobile: string;
  fullName: string;
  businessType: BusinessType;
  status: VendorStatus;
  emailVerified: boolean;
  mobileVerified: boolean;
  storeName: string | null;
  slug: string | null;
  /** Asked at sign-up; null for shops from before. */
  city: string | null;
  onboarding: VendorOnboarding;
  currentStep: number;
  completedSteps: number[];
  commissionRate: number | null;
  tier: VendorTier | null;
  changesRequested: ChangesRequested | null;
  rejectionReason: string | null;
  submittedAt: string | null;
  approvedAt: string | null;
  /** An Offline Store account: its own shop's stock and screen, never the website. */
  storeOnly: boolean;
  /** Riderzpro itself: its products are the site's own range, and it pays itself no commission. */
  house: boolean;
};

/** Where a signed-in vendor belongs: an Offline Store and an approved seller in the panel, others at their application. */
export function vendorHome({ status, storeOnly }: { status: VendorStatus; storeOnly: boolean }): string {
  return storeOnly || status === "approved" || status === "suspended" ? "/vendor/dashboard" : kycHref(status);
}

/** The two sign-in pages. */
export type VendorDoor = "seller" | "store";
export const DOORS: Record<VendorDoor, string> = { seller: "/vendor/auth", store: "/offline-store" };
export const doorOf = (v: { storeOnly: boolean }): VendorDoor => (v.storeOnly ? "store" : "seller");

/** Where an unapproved seller carries on with KYC: the application to fill in, or its review status. */
export const kycHref = (status: VendorStatus): string =>
  status === "submitted" || status === "under_review" ? "/vendor/pending" : "/vendor/onboarding";

/* --------------------------------------------------------------- product */

export const PRODUCT_STATUSES = ["draft", "pending_review", "live", "changes_requested", "rejected", "archived"] as const;
export type VendorProductStatus = (typeof PRODUCT_STATUSES)[number];

export const PART_TYPES = ["oem", "genuine", "aftermarket"] as const;
export type PartType = (typeof PART_TYPES)[number];
export const PART_TYPE_LABELS: Record<PartType, string> = {
  oem: "OEM (Original Equipment)",
  genuine: "Genuine brand part",
  aftermarket: "Aftermarket",
};

export const GST_RATES = [0, 5, 12, 18, 28] as const;
export type GstRate = (typeof GST_RATES)[number];

/** Content fields — changing them on a live product needs review again. */
export type VendorProductContent = {
  title: string;
  brand: string;
  department: DepartmentSlug;
  groupSlug: string;
  partType: PartType;
  hsn: string | null;
  gstRate: GstRate;
  warrantyMonths: number | null;
  summary: string | null;
  highlights: string[];
  specs: { label: string; value: string }[];
  /** Vehicle model slugs from src/lib/data/vehicles.ts, or ["universal"]. */
  fitment: string[];
  /** File ids of product images, in display order (1–8). */
  images: string[];
  /** Set when this product is one option of a listing (colour, size and/or car model); null otherwise. */
  variant: VendorVariant | null;
};

/**
 * One option of a seller's listing, like Riderzpro's own covers (`ProductVariant`): every option is
 * its own product (own SKU, price, stock and photos), and the products of one listing show on one
 * page with colour, size and car-model pickers. `family` is made from `listing` by the server and is
 * only shared within one seller.
 */
export type VendorVariant = {
  /** The listing's name as the seller types it, e.g. "Premium Car Body Cover". */
  listing: string;
  /** Key of the listing within the seller: slugify(listing). Set by the server. */
  family: string;
  colour: string | null;
  size: string | null;
  /** A vehicle model slug from src/lib/data/vehicles.ts, for options per car. */
  car: string | null;
};

/** Commercial fields — a vendor may change these on a live product without review. */
export type VendorProductCommercial = {
  sku: string;
  mrp: number;
  price: number;
  stock: number;
  lowStockAt: number;
  /** Lowest price Salesman AI may bargain down to on the shop screen; null = no floor. */
  minPrice: number | null;
};

export type VendorProduct = VendorProductContent &
  VendorProductCommercial & {
    id: string;
    vendorId: string;
    /** The seller's own shop category for the Offline Store screen (not reviewed; see store-categories). */
    storeCategoryId: string | null;
    slug: string;
    status: VendorProductStatus;
    /** Content edits to a live product, waiting for review. The live content stays on sale meanwhile. */
    pendingRevision: VendorProductContent | null;
    reviewNotes: { note: string; fields: string[]; at: string } | null;
    rejectionReason: string | null;
    submittedAt: string | null;
    approvedAt: string | null;
    createdAt: string;
    updatedAt: string;
  };

/* ----------------------------------------------------------------- order */

export const VENDOR_ORDER_STATUSES = [
  "new",
  "accepted",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
  "return_requested",
  "returned",
] as const;
export type VendorOrderStatus = (typeof VENDOR_ORDER_STATUSES)[number];

/** Moves a vendor may make on their own order. Admin may also cancel or record returns. */
export const VENDOR_ORDER_MOVES: Partial<Record<VendorOrderStatus, VendorOrderStatus[]>> = {
  new: ["accepted", "cancelled"],
  accepted: ["packed", "cancelled"],
  packed: ["shipped"],
  shipped: ["delivered"],
};

export const VENDOR_ORDER_LABELS: Record<VendorOrderStatus, string> = {
  new: "New",
  accepted: "Accepted",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  return_requested: "Return requested",
  returned: "Returned",
};

/* --------------------------------------------------------------- payouts */

/** GST charged on the platform commission. */
export const COMMISSION_GST_RATE = 0.18;
/** Days after delivery before an order's money is due to the vendor (return window buffer). */
export const SETTLEMENT_DELAY_DAYS = 7;
export const DEFAULT_COMMISSION_RATE = 10;

/**
 * Commission split for one delivered vendor order. All integer rupees. `gst`: Riderzpro's commission carries
 * GST, which it can only charge while registered for it (src/lib/invoice/supplier.ts).
 */
export function settlementFor(subtotal: number, commissionRate: number, gst: boolean) {
  const commission = Math.round((subtotal * commissionRate) / 100);
  const commissionGst = gst ? Math.round(commission * COMMISSION_GST_RATE) : 0;
  return { gross: subtotal, commission, commissionGst, net: subtotal - commission - commissionGst };
}

/* ------------------------------------------------------------------ cart */

/** Cart-line slugs for vendor products carry this prefix, so they never collide with house slugs. */
export const VENDOR_LINE_PREFIX = "vendor:";
export const vendorLineSlug = (productSlug: string) => `${VENDOR_LINE_PREFIX}${productSlug}`;
export const isVendorLineSlug = (slug: string) => slug.startsWith(VENDOR_LINE_PREFIX);

/** Public URLs. */
/** Public seller storefront (online marketplace). */
export const storeHref = (vendorSlug: string) => `/sellers/${vendorSlug}`;
export const vendorProductHref = (vendorSlug: string, productSlug: string) => `/sellers/${vendorSlug}/${productSlug}`;
/** The owner-only Offline Store screen for the seller's physical shop. */
export const offlineStoreHref = (vendorSlug: string) => `/store/${vendorSlug}`;
export const fileHref = (fileId: string) => `/api/files/${fileId}`;

/** What the seller is told after saving a product: whether it is on their Offline Store screen now. */
export function screenNotice(p: { status: string; stock: number }): string {
  if (p.status === "archived" || p.status === "rejected") return "It is not on your shop screen.";
  return p.stock > 0 ? "It is on your shop screen now." : "Add stock to show it on your shop screen.";
}
