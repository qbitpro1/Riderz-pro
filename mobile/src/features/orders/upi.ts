/** Why a typed transaction ID can't be right, or null. The server checks the same. Empty is fine: it is optional. */
export function referenceProblem(typed: string): string | null {
  const v = typed.replace(/[\s-]/g, "");
  return v === "" || /^[A-Za-z0-9]{8,40}$/.test(v) ? null : "Usually 12 digits. Copy it from your UPI app, or leave it empty.";
}
