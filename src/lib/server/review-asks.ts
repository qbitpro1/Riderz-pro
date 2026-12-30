import "server-only";

import { SITE } from "@/lib/data/site";
import { sql, sqlOne } from "@/lib/db/client";
import { sendEmail, sendOnce } from "./messaging";
import { siteUrl } from "./order-emails";

/**
 * ASKING FOR A REVIEW AFTER DELIVERY
 *
 * Every delivered order is asked about, whatever we expect the answer to be, and nothing is given for it. Three ways,
 * all ending on the order's page (or its screen in the app), where the review is written:
 *   - a card on the website for a signed-in customer (ReviewAsk), until they review it or 60 days pass;
 *   - a message on the phone, once, the day after delivery (app_events "review");
 *   - an email, once, the day after delivery, when an email service is set up.
 * The panels also have a WhatsApp button for the team to ask by hand (lib/orders/review-link.ts).
 */

const DAYS_ON_SITE = 60;

/** When the order `o` reached its customer; null while nothing of it has, or if all of it came back. */
const DELIVERED_AT = `(SELECT max(d.at) FROM (
    SELECT COALESCE(o.house_delivered_at, o.updated_at) AS at
     WHERE o.house_returned_at IS NULL AND (o.house_delivered_at IS NOT NULL OR o.status = 'completed')
       AND EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.product_kind = 'house')
    UNION ALL
    SELECT vo.delivered_at FROM vendor_orders vo WHERE vo.order_id = o.id AND vo.status = 'delivered') d)`;
/** Delivered to an account, from the website or the app, and not reviewed at all yet. */
const UNREVIEWED = "o.status <> 'cancelled' AND o.channel <> 'store' AND o.customer_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.order_id = o.id)";

export type ReviewAskView = { number: string; title: string; more: number };

/** The newest delivered order this customer hasn't reviewed, for the card on the website. */
export async function reviewAsk(customerId: string): Promise<ReviewAskView | null> {
  const r = await sqlOne<{ number: string; title: string; items: number }>(
    `SELECT x.number, (SELECT i.title FROM order_items i WHERE i.order_id = x.id ORDER BY i.line_total DESC, i.id LIMIT 1) AS title,
            (SELECT count(*)::int FROM order_items i WHERE i.order_id = x.id) AS items
       FROM (SELECT o.id, o.number, ${DELIVERED_AT} AS at FROM orders o WHERE o.customer_id = $1 AND ${UNREVIEWED}) x
      WHERE x.at > now() - make_interval(days => ${DAYS_ON_SITE}) ORDER BY x.at DESC LIMIT 1`,
    [customerId],
  );
  return r && { number: r.number, title: r.title, more: r.items - 1 };
}

/** May the team still ask about this order? Delivered and not reviewed. */
export async function canAskReview(orderId: string): Promise<boolean> {
  const r = await sqlOne<{ at: Date | null }>(`SELECT ${DELIVERED_AT} AS at FROM orders o WHERE o.id = $1 AND ${UNREVIEWED}`, [orderId]);
  return r !== null && r.at !== null;
}

export function reviewEmail(o: { number: string; name: string }): { subject: string; text: string; html: string } {
  const first = o.name.trim().split(/\s+/)[0] || "there";
  const url = `${siteUrl()}/account/orders/${o.number}#review`;
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const lines = [`Hi ${first},`, `Your order ${o.number} has reached you. How was it? Good or bad, a line or two helps other shoppers and tells us what to do better.`];
  return {
    subject: `How was your order ${o.number}?`,
    text: [...lines, `Write your review: ${url}`, `Something wrong with it? Call us on ${SITE.phone} or reply to this email.`, "Riderzpro"].join("\n\n"),
    html: `<div style="font:15px/1.6 Arial,sans-serif;max-width:520px">${lines.map((l) => `<p>${esc(l)}</p>`).join("")}<p><a href="${esc(url)}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-weight:700">Write your review</a></p><p style="color:#666;font-size:13px">Something wrong with it? Call us on ${esc(SITE.phone)} or reply to this email.</p><p>Riderzpro</p></div>`,
  };
}

/** India's hour of the day. A phone isn't woken at night to be asked for a review. */
const hourInIndia = (now: Date) => Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(now));

/** From the hourly housekeeping: asks once about orders delivered one to seven days ago, between 10 am and 8 pm. */
export async function askForReviews(now = new Date()): Promise<number> {
  const hour = hourInIndia(now);
  if (hour < 10 || hour >= 20) return 0;
  const due = await sql<{ id: string; number: string; name: string; email: string | null; phone: boolean }>(
    `SELECT x.id, x.number, x.customer_name AS name, x.email, EXISTS (SELECT 1 FROM app_push_tokens t WHERE t.customer_id = x.customer_id) AS phone
       FROM (SELECT o.id, o.number, o.customer_name, o.customer_id, ${DELIVERED_AT} AS at,
                    COALESCE(o.customer_email, CASE WHEN c.email_verified_at IS NOT NULL THEN c.email END) AS email
               FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.created_at > now() - interval '120 days' AND ${UNREVIEWED}) x
      WHERE x.at BETWEEN $1::timestamptz - interval '7 days' AND $1::timestamptz - interval '20 hours' ORDER BY x.at LIMIT 200`,
    [now.toISOString()],
  );
  let asked = 0;
  for (const o of due) {
    if (o.phone) {
      asked += (await sql("INSERT INTO app_events (order_id, kind) VALUES ($1, 'review') ON CONFLICT DO NOTHING RETURNING id", [o.id])).length;
    }
    if (o.email && process.env.RESEND_API_KEY) {
      const to = o.email;
      const r = await sendOnce({ kind: "review_request", orderId: o.id, channel: "email" }, () => sendEmail({ to, ...reviewEmail(o), replyTo: SITE.email }));
      if (!r.repeat) asked++;
    }
  }
  return asked;
}
