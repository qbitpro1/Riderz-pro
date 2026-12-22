/** Whole rupees as shoppers read them: 124999 → "₹1,24,999". Written out so every phone groups the same way. */
export function rupees(n: number): string {
  const digits = String(Math.round(Math.abs(n)));
  const last = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${n < 0 ? "−" : ""}₹${rest ? `${rest},` : ""}${last}`;
}

/** Whole percent off MRP, or null when there is no real saving. */
export function percentOff(price: number, mrp: number | null | undefined): number | null {
  if (!mrp || mrp <= price) return null;
  const off = Math.floor(((mrp - price) / mrp) * 100);
  return off >= 1 ? off : null;
}
