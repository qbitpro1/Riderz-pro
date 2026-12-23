/**
 * How a customer can pay today, from the same settings the checkout uses (RAZORPAY_*, CASH_ON_DELIVERY,
 * COD_MAX_TOTAL), for the texts that explain it: they must not offer what the checkout doesn't. Server only.
 */
const env = (k: string) => (process.env[k] ?? "").trim();

export const paysOnline = () => Boolean(env("RAZORPAY_KEY_ID") && env("RAZORPAY_KEY_SECRET"));
export const paysCash = () => env("CASH_ON_DELIVERY").toLowerCase() !== "off";
export const cashLimit = () => {
  const n = Number(env("COD_MAX_TOTAL"));
  return `₹${(Number.isFinite(n) && n > 0 ? Math.floor(n) : 10_000).toLocaleString("en-IN")}`;
};
