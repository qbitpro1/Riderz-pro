import "server-only";

/**
 * Cash on delivery: on unless CASH_ON_DELIVERY=off. Orders up to COD_MAX_TOTAL rupees (default 10,000).
 * A COD order is placed at once (no payment step); sellers are told straight away; the admin confirms
 * it (that sends the invoice and confirmation), and it is marked paid when the order is completed.
 */
export function codEnabled(): boolean {
  return (process.env.CASH_ON_DELIVERY ?? "").trim().toLowerCase() !== "off";
}

export function codMaxTotal(): number {
  const n = Number(process.env.COD_MAX_TOTAL);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 10_000;
}
