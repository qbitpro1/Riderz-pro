import { CASH_MAX_WITH_UPI } from "./upi";

/**
 * How a customer can pay today, from the settings the checkout itself uses (RAZORPAY_*, UPI_PAYMENTS,
 * CASH_ON_DELIVERY, COD_MAX_TOTAL). The texts that explain it read them too: they must not offer what the
 * checkout doesn't. Server only.
 */
const env = (k: string) => (process.env[k] ?? "").trim();

export const paysOnline = () => Boolean(env("RAZORPAY_KEY_ID") && env("RAZORPAY_KEY_SECRET"));
/** Scan our QR code and send the screenshot (upi.ts). On unless UPI_PAYMENTS=off. */
export const paysUpi = () => env("UPI_PAYMENTS").toLowerCase() !== "off";
export const paysCash = () => env("CASH_ON_DELIVERY").toLowerCase() !== "off";
/** The largest order that can be paid in cash, in rupees. */
export const cashMax = (): number => {
  const n = Number(env("COD_MAX_TOTAL"));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : paysUpi() ? CASH_MAX_WITH_UPI : 10_000;
};
export const cashLimit = () => `₹${cashMax().toLocaleString("en-IN")}`;
