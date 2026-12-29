import "server-only";

import { cashMax, paysCash } from "@/lib/payments/ways";

/**
 * Cash on delivery: on unless CASH_ON_DELIVERY=off. Orders up to COD_MAX_TOTAL rupees (default 1,000 while
 * customers can pay by UPI, else 10,000).
 * A COD order is placed at once (no payment step); sellers are told straight away; the admin confirms
 * it (that sends the invoice and confirmation), and it is marked paid when the order is completed.
 */
export const codEnabled = paysCash;
export const codMaxTotal = cashMax;
