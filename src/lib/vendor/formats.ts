/**
 * Indian business identifiers, mobile numbers, pincodes and states: formats and clean-up. No zod here
 * (./validators has the schemas), so any page can use it. FORMAT checks only: see ./validators.
 */

const GST_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The 15th GSTIN character: the checksum of the first 14 (base 36, weights 1,2,1,2…). */
export function gstinCheckChar(first14: string): string | null {
  if (first14.length !== 14) return null;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = GST_CHARSET.indexOf(first14[i]);
    if (v === -1) return null;
    const p = v * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return GST_CHARSET[(36 - (sum % 36)) % 36];
}

/** GST state codes 01–38 and 97 (other territory). */
const GST_STATE_CODES = new Set([
  ...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, "0")),
  "97",
]);

export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const MOBILE_RE = /^[6-9][0-9]{9}$/;
export const PINCODE_RE = /^[1-9][0-9]{5}$/;

export function normaliseId(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}

/** Indian mobile without +91, spaces or a leading 0. */
export function normaliseMobile(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

export function gstinProblem(raw: string): string | null {
  const g = normaliseId(raw);
  if (g.length !== 15) return "A GSTIN has 15 characters.";
  if (!GSTIN_RE.test(g)) return "That is not a valid GSTIN format.";
  if (!GST_STATE_CODES.has(g.slice(0, 2))) return "The first two digits are not a GST state code.";
  if (gstinCheckChar(g.slice(0, 14)) !== g[14]) return "The last character does not match — check for a typo.";
  return null;
}

/** PAN is characters 3–12 of a GSTIN. */
export const panFromGstin = (gstin: string) => normaliseId(gstin).slice(2, 12);

export const last4 = (value: string) => value.slice(-4);

/** "XXXXXX1234" */
export const maskTail = (last: string, length = 10) => `${"X".repeat(Math.max(0, length - last.length))}${last}`;

export const INDIAN_STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh",
  "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry",
  "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand",
  "West Bengal",
] as const;
