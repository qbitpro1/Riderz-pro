export type Identifier = { channel: "mobile" | "email"; value: string };

/** A 10-digit Indian mobile, however it is typed: +91, a leading 0, spaces. Null when it isn't one. */
export function mobileOf(text: string): string | null {
  const digits = text.replace(/\D/g, "").replace(/^(?:0091|91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export const emailOf = (text: string): string | null => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text.trim()) ? text.trim().toLowerCase() : null);

/** What was typed in the one sign-in box. */
export function identify(text: string): Identifier | null {
  const email = text.includes("@") ? emailOf(text) : null;
  if (email) return { channel: "email", value: email };
  const mobile = mobileOf(text);
  return mobile ? { channel: "mobile", value: mobile } : null;
}

export const passwordProblem = (p: string): string | null => (p.length < 8 ? "Use at least 8 characters" : !/[A-Za-z]/.test(p) || !/\d/.test(p) ? "Use letters and numbers" : null);
