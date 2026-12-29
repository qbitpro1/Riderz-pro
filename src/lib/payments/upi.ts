/**
 * PAYING BY UPI: SCAN, PAY, SEND THE SCREENSHOT
 *
 * No payment company is involved. The customer scans Riderzpro's own QR code, pays from any UPI app and sends
 * the screenshot from their order page. A person compares it with the bank account and approves it; only then
 * is the order paid and confirmed (src/lib/server/upi.ts). A screenshot alone never counts as a payment.
 *
 * Every order gets a code of its own: the text of our Google Pay Business code with the order's amount and number
 * added, so the customer types neither.
 *
 * Client-safe. To be paid somewhere else, change UPI_CODE to the text inside that account's QR code, and the ID and
 * name with it.
 */
export const UPI_ID = "9811886661-1@okbizaxis";
/** The name the customer's UPI app shows before they pay. */
export const UPI_PAYEE = "INDUS ENTERPRISES";
/** The text of our printed QR code (Google Pay Business, December 2026). */
const UPI_CODE = "upi://pay?pa=9811886661-1@okbizaxis&pn=INDUS%20ENTERPRISES&mc=5013&aid=uGICAgICTkeSWJg&ver=01&mode=01&tr=BCR2DN6TVO54NOA5";
/** What an order's QR code says: our account, the exact amount, and the order number as the payment's note. */
export const upiLink = (rupees: number, orderNumber: string): string => {
  if (!Number.isSafeInteger(rupees) || rupees <= 0) throw new Error("Not an amount to pay");
  return `${UPI_CODE}&am=${rupees}.00&cu=INR&tn=${encodeURIComponent(orderNumber)}`;
};
export const upiQrHref = (orderNumber: string) => `/api/account/orders/${orderNumber}/upi`;

/** With UPI on, cash on delivery is only for orders up to this many rupees (COD_MAX_TOTAL changes it). */
export const CASH_MAX_WITH_UPI = 1000;
/** Hours an order waits for its screenshot, counted again after one is turned down. */
export const UPI_HOLD_HOURS = 24;
/** Unpaid UPI orders one customer may have open: each holds stock. */
export const UPI_MAX_OPEN = 3;
/** A customer may still send the screenshot of an order that ran out this many days ago: the money may have been sent. */
export const UPI_LATE_DAYS = 30;

/**
 *   waiting    nothing sent yet
 *   submitted  a screenshot waits for the team
 *   rejected   the last one was turned down; the customer can send another
 *   approved   the money is in the account
 */
export type UpiStatus = "waiting" | "submitted" | "rejected" | "approved";

/** For the customer's own order page. */
export type UpiCustomerView = {
  status: UpiStatus;
  amount: number;
  holdUntil: string;
  /** Why the last screenshot was turned down. */
  reason: string | null;
  /** May a screenshot be sent now? Also true for a while after an unpaid order ran out. */
  canSend: boolean;
  orderCancelled: boolean;
};

/** One screenshot, for the admin. */
export type UpiProofView = {
  id: string;
  imageUrl: string;
  reference: string | null;
  submittedAt: string;
  decision: "approved" | "rejected" | null;
  reason: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  /** Other orders that sent the same picture or the same transaction ID. */
  alsoOn: { orderId: string; number: string; what: "picture" | "reference" }[];
};
export type UpiAdminView = { status: UpiStatus; amount: number; holdUntil: string; proofs: UpiProofView[] };

export const proofHref = (fileId: string) => `/api/payment-proofs/${fileId}`;

/** As the customer typed it → letters and digits only, or null when empty. */
export const cleanReference = (v: string): string | null => v.replace(/[\s-]/g, "").toUpperCase() || null;
/** UPI's own number has 12 digits; some apps show a longer one of letters and digits. */
export const REFERENCE_RE = /^[A-Z0-9]{8,40}$/;
export const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PROOF_MAX_MB = 15;
