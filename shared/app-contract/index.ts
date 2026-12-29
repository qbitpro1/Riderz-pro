/**
 * THE BUYER APP'S CONTRACT
 *
 * What the app sends to and gets from /api/app/v1, shared by the server (src/lib/server/app) and the
 * app (mobile/). Types only.
 *
 * Old app versions stay on phones for months, so within v1 a field is only ever ADDED: never renamed,
 * removed or given another meaning. A breaking change is v2.
 *
 * Answers are { ok: true, ...data } or { ok: false, error, message, fields? }. Money is whole rupees,
 * all charges in it. Every request names the app: `X-Riderzpro-App: android/1.2.0`; signed-in ones send
 * `Authorization: Bearer <token>`.
 */

export type AppFailure = { ok: false; error: string; message: string; fields?: Record<string, string> };

/* ----------------------------------------------------------------- shared */

/**
 * A photo. `url` starts with "/" and holds "{w}": put the server's address in front and one of
 * `config.imageWidths` in place of {w}. The server answers it at that width.
 */
export type AppImage = { url: string; alt: string; fit: "contain" | "cover"; /** The photo's own background. */ tone: "light" | "dark" };

export type SellerRef = { slug: string; name: string };

/** Why a product can't be added, in words for the shopper. null = it can. */
export type Note = "Coming soon" | "Out of stock" | "Price on request" | null;

export type ProductCard = {
  /** With `seller`, names the product: /products/{slug} or /sellers/{seller.slug}/products/{slug}. */
  slug: string;
  seller: SellerRef | null;
  /** The cart line to add when `hasOptions` is false. */
  lineId: string;
  title: string;
  brand: string;
  /** null when no price may be shown. */
  price: number | null;
  mrp: number | null;
  /** The price is the lowest of several. */
  from: boolean;
  image: AppImage | null;
  buyable: boolean;
  note: Note;
  /** A colour, size or car has to be chosen first: open the product. */
  hasOptions: boolean;
  /** Fits the car asked for. false when no car was given or the source doesn't say. */
  fits: boolean;
  rating: { average: number; count: number } | null;
};

/** Where a banner or tile leads. */
export type AppLink =
  | { to: "category"; category: string; group?: string }
  | { to: "search"; q: string }
  | { to: "product"; slug: string; seller?: string }
  | { to: "offers" };

/* ----------------------------------------------------------------- config */

export type AppConfig = {
  /** The oldest app version still allowed, "1.0.0". Older ones ask for an update. */
  minVersion: string;
  /** A message for the top of the home screen, or null. */
  notice: string | null;
  payments: { online: boolean; cod: boolean; codMax: number; /** By UPI to our own account, with a screenshot the team checks. Missing: not offered. */ upi?: boolean };
  /** `freeOver` is 1 when delivery is free on every order. */
  delivery: { fee: number; freeOver: number; dispatchHours: number };
  limits: { qtyPerLine: number; cartLines: number; addresses: number };
  signIn: { codes: { mobile: boolean; email: boolean }; /** Channels where an account can be opened with a password. */ passwordSignUp: { mobile: boolean; email: boolean }; /** The client ID "Continue with Google" asks with; null or missing: it is off. */ google?: string | null };
  imageWidths: number[];
  searchSuggestions: string[];
  states: string[];
  /** Riderzpro is registered for GST: only then may the app say anything about GST. Missing: it isn't. */
  gst?: boolean;
  support: { phone: string; email: string };
};

/** What the app counts, a number per day and nothing about who. */
export type UsageEvent = "open" | "product" | "search" | "add" | "checkout" | "order" | "payment_failed";

/* -------------------------------------------------------------- browsing */

export type Category = { slug: string; name: string; tagline: string; image: AppImage; count: number; groups: { slug: string; name: string; count: number }[] };

export type Vehicle = { slug: string; make: string; makeSlug: string; name: string; years: number[]; variants: string[] };

export type Facet = { value: string; label: string; count: number };

export type ProductList = {
  products: ProductCard[];
  total: number;
  /** Pass back as ?cursor= for the next page; null at the end. */
  next: string | null;
  /** Only with the first page. */
  facets: { categories: Facet[]; groups: Facet[]; brands: Facet[]; availability: Facet[] } | null;
  sorts: { key: string; label: string }[];
  /** The car the cards' `fits`, prices and photos are for: one named in the search wins over ?car=. */
  car: { slug: string; name: string } | null;
};

export type HomeSection =
  | { type: "banners"; title: string; banners: { title: string; text: string; button: string; image: AppImage; link: AppLink }[] }
  | { type: "categories"; title: string; categories: Category[] }
  | { type: "products"; id: string; title: string; products: ProductCard[]; more: AppLink | null }
  | { type: "offers"; title: string; offers: Offer[] };

export type Offer = { code: string; title: string; text: string; minOrder: number; endsAt: string | null };

export type Review = { id: string; name: string; city: string | null; vehicle: string | null; rating: number; title: string | null; body: string; date: string };

export type ProductDetail = ProductCard & {
  images: AppImage[];
  code: string | null;
  category: { slug: string; name: string };
  group: { slug: string; name: string };
  /** Units left, only when few enough to mention. */
  left: number | null;
  /** Choices that change the price. The line id is `slug?option=value&…`, options in A to Z order. */
  options: { id: string; name: string; values: { id: string; label: string; priceDelta: number; mrpDelta: number; available: boolean }[] }[];
  /** Other colours, sizes and cars of the same listing; each is a product of its own. Empty when there is one. */
  variants: { slug: string; seller: SellerRef | null; colour: string | null; size: string | null; car: string | null; price: number | null; mrp: number | null; buyable: boolean; current: boolean }[];
  summary: string | null;
  highlights: string[];
  specs: { label: string; value: string }[];
  /** `cars` are names. `answer`: does it fit the car asked for? "unknown" when the source doesn't say. */
  fitment: { universal: boolean; cars: string[]; answer: "yes" | "no" | "unknown" | null };
  warranty: string | null;
  /** When it leaves us, or how long it takes. null when the source doesn't say. */
  delivery: string | null;
  /** The seller's own return rule. null for Riderzpro's products: the returns policy applies. */
  returns: string | null;
  installation: { price: number | null } | null;
  /** offered: the shopper picks self installation or the price above. self: they fit it. none: nothing to fit. Missing: not said. */
  installChoice?: "offered" | "self" | "none";
  reviews: Review[];
  similar: ProductCard[];
  /** The page to share. */
  shareUrl: string;
};

/* ------------------------------------------------------------------ cart */

export type CartRequestLine = { id: string; qty: number; install?: boolean };

export type CartLine = {
  id: string;
  slug: string;
  seller: SellerRef | null;
  title: string;
  variant: string | null;
  image: AppImage | null;
  /** Today's price for one; null when it can't be bought any more. */
  price: number | null;
  mrp: number | null;
  qty: number;
  /** Installation for one, when chosen. */
  install: number | null;
  state: "ok" | "short" | "sold_out" | "coming_soon" | "gone";
  /** With "short": how many are left. */
  left: number | null;
};

export type Cart = {
  lines: CartLine[];
  totals: { items: number; install: number; delivery: number; total: number; /** Rupees more for free delivery; 0 when it is free. */ toFreeDelivery: number };
  /** Every line can be ordered as it is. */
  ready: boolean;
};

export type CouponAnswer = { code: string; title: string; discount: number; freeDelivery: boolean; delivery: number; total: number };

/* --------------------------------------------------------------- account */

export type Customer = {
  id: string;
  name: string | null;
  mobile: string | null;
  email: string | null;
  mobileVerified: boolean;
  emailVerified: boolean;
  hasPassword: boolean;
  car: { brandSlug: string; modelSlug: string; variant: string; year: number; label: string } | null;
};

export type SignedIn = { token: string; customer: Customer; /** First sign-in: ask for a name. */ created: boolean };

export type Address = { id: string; label: string; name: string; mobile: string; address: string; city: string; state: string; pincode: string; isDefault: boolean };

/* ---------------------------------------------------------------- orders */

/** What Razorpay's payment screen needs. The secret never leaves the server. */
export type PaymentStart = { keyId: string; razorpayOrderId: string; amountPaise: number; currency: "INR"; timeoutSeconds: number };

export type PlacedOrder = {
  order: { number: string; total: number };
  /** null: nothing to pay now (cash on delivery, or already paid). */
  payment: PaymentStart | null;
  paid: boolean;
  /** The same request had already placed this order. */
  repeated: boolean;
  /** Placed, and to be paid by UPI on the order's own page (UpiPayment). */
  upi?: true;
};

/**
 * Paying one order by UPI: the customer pays in their own UPI app, then sends the screenshot, which the team
 * approves. `link` opens a UPI app with the amount filled in and `qr` is the same as a picture (a data: address);
 * both are null when nothing may be paid now.
 */
export type UpiPayment = {
  status: "waiting" | "submitted" | "rejected" | "approved";
  amount: number;
  /** Without a screenshot by then the order is cancelled. */
  holdUntil: string;
  /** Why the last screenshot was turned down. */
  reason: string | null;
  /** A screenshot may be sent now; also for a while after an unpaid order was cancelled. */
  canSend: boolean;
  orderCancelled: boolean;
  id: string;
  payee: string;
  link: string | null;
  qr: string | null;
};

export type OrderStatus = "placed" | "confirmed" | "completed" | "cancelled";

export type OrderSummary = { number: string; status: OrderStatus; createdAt: string; total: number; itemCount: number; firstItem: string; /** Placed, to be paid by UPI, and not paid yet. */ upi?: UpiPayment["status"] };

export type OrderPart = {
  key: string;
  seller: string;
  status: string | null;
  courier: string | null;
  trackingNumber: string | null;
  /** The courier's tracking page. */
  trackingUrl?: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  items: { id: string; title: string; variant: string | null; qty: number; unitPrice: number; installPrice: number; lineTotal: number; product: { slug: string; seller: string | null } | null; /** The cart line that orders it again. */ lineId: string | null }[];
  rider: { firstName: string; vehicle: string; status: string; code: string | null } | null;
};

export type Tracking = {
  /** A rider is on the way: ask again every 10 seconds. */
  live: boolean;
  /** `approximate`: found from the address, not the phone's location. */
  deliveryPoint: { lat: number; lng: number; approximate: boolean } | null;
  jobs: {
    /** The `key` of the order part being delivered. */
    key: string;
    status: "offered" | "accepted" | "picked_up" | "delivered";
    riderFirstName: string;
    rider: { lat: number; lng: number; accuracy: number; at: string; ageS: number } | null;
    distanceM: number | null;
    etaMin: number | null;
    route: [number, number][] | null;
    arriving: boolean;
    arrived: boolean;
    steps: { label: string; at: string | null }[];
  }[];
};

/**
 * The order's bill as issued: Riderzpro's or, when Riderzpro has none and there is one seller, that seller's.
 * "pending": comes once the order is delivered. "none": this order has none from Riderzpro. `bills` has every
 * bill of the order by itself, for an app that can show more than one.
 */
export type InvoiceAnswer = ({ state: "issued"; invoice: Invoice } | { state: "pending" | "none"; /** Given instead of an invoice when no GST was charged: nothing on it is about tax. */ receipt?: Receipt }) & { bills?: Bill[] };

/** One seller's bill in an order. `key` and `seller` are the order part's; "house" is Riderzpro. */
export type Bill = {
  key: string;
  seller: string;
  state: "issued" | "pending" | "none";
  invoice?: Invoice;
  receipt?: Receipt;
  /** Set when the goods were cancelled or sent back after the bill was made. */
  mark?: { state: "cancelled" | "returned"; at: string | null };
};

/** What was bought and what it cost. `amount` covers the quantity and its installation; `seller` null is Riderzpro's own. */
export type Receipt = {
  number: string;
  placedAt: string;
  from: { name: string; email: string; phone: string };
  buyer: { name: string; phone: string; address: string; city: string; state: string; pincode: string };
  items: { title: string; variant: string | null; qty: number; unitPrice: number; installPrice: number; amount: number; seller: string | null }[];
  subtotal: number;
  delivery: number;
  discount: number;
  couponCode: string | null;
  total: number;
  payment: string;
};

export type Invoice = {
  number: string;
  issuedAt: string;
  order: { number: string; placedAt: string; total: number };
  supplier: { legalName: string; tradeName: string; gstin: string; address: string; state: string; stateCode: string; email: string; phone: string };
  buyer: { name: string; phone: string; email: string | null; address: string; city: string; state: string; pincode: string };
  placeOfSupply: { state: string; code: string | null };
  intraState: boolean;
  lines: { kind: "goods" | "installation" | "delivery"; title: string; variant: string | null; hsn: string | null; qty: number; rate: number; gstRate: number; discount?: number; taxable: number; cgst: number; sgst: number; igst: number; amount: number }[];
  totals: { taxable: number; cgst: number; sgst: number; igst: number; amount: number };
  amountInWords: string;
  coupon?: { code: string; discount: number };
  sellerItems: { title: string; variant: string | null; qty: number; amount: number; seller: string }[];
};

export type Help = { faq: { title: string; items: { q: string; a: string }[] }[]; policies: { title: string; url: string }[]; topics: { value: string; label: string }[] };

export type Ticket = { id: string; topic: string; orderNumber: string | null; body: string; status: "open" | "answered" | "closed"; reply: string | null; repliedAt: string | null; createdAt: string };

export type Order = OrderSummary & {
  subtotal: number;
  shipping: number;
  discount: number;
  couponCode: string | null;
  name: string;
  phone: string;
  email: string | null;
  address: string;
  city: string;
  state: string;
  pincode: string;
  notes: string | null;
  /** What its customer gets: an order confirmed before Riderzpro registered for GST has a receipt. */
  bill?: "invoice" | "receipt";
  parts: OrderPart[];
  payment: { method: string; status: string; label: string; refundedRupees: number } | null;
  /** Set for an order paid by UPI to our own account. */
  upiPayment?: UpiPayment | null;
  /** What can be reviewed now. productSlug null = the order as a whole. */
  reviews: { productSlug: string | null; title: string; reviewed: boolean }[];
};
