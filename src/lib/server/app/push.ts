import "server-only";

import { after } from "next/server";
import { sql } from "@/lib/db/client";

/**
 * ORDER UPDATES ON PHONES
 *
 * The database notes each event (migration 030); this sends them through Expo's push service, which passes
 * them on to Google and Apple. Each goes once to each of the customer's phones. A message carries the
 * order number and what happened, never a name, address or phone number: it shows on a locked screen.
 */

type Kind = "confirmed" | "shipped" | "arriving" | "delivered" | "cancelled" | "refunded" | "review";

/** What the phone shows. */
export function pushText(kind: Kind, number: string, part: boolean): { title: string; body: string } {
  const some = part ? "Part of your order" : "Your order";
  switch (kind) {
    case "confirmed":
      return { title: "Order confirmed", body: `${number} is confirmed. We'll tell you when it leaves.` };
    case "shipped":
      return { title: "On its way", body: `${some} ${number} has been shipped.` };
    case "arriving":
      return { title: "Almost there", body: `The rider with ${number} is close. Keep your delivery code ready.` };
    case "delivered":
      return { title: "Delivered", body: `${some} ${number} has been delivered.` };
    case "cancelled":
      return { title: "Order cancelled", body: `${some} ${number} was cancelled. Open it for details.` };
    case "refunded":
      return { title: "Refund sent", body: `Your refund for ${number} is on its way to you.` };
    case "review":
      return { title: "How was your order?", body: `Tap to rate ${number}. Good or bad, it helps other shoppers.` };
  }
}

const production = () => process.env.NODE_ENV === "production";
/** Tests point this at a stand-in. Ignored in production. */
const base = () => (!production() && process.env.EXPO_PUSH_BASE?.trim()) || "https://exp.host/--/api/v2/push";
const printOnly = () => !production() && !process.env.EXPO_PUSH_BASE && process.env.PUSH_SEND_IN_DEV !== "true";

async function expo<T>(path: string, body: unknown): Promise<T> {
  const token = process.env.EXPO_ACCESS_TOKEN?.trim();
  const res = await fetch(`${base()}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Expo push answered ${res.status}`);
  return ((await res.json()) as { data: T }).data;
}

type Ticket = { status: "ok"; id: string } | { status: "error"; message?: string; details?: { error?: string } };
type Waiting = { id: string; order_id: string; kind: Kind; ref: string; number: string; customer_id: string | null; whole_cancelled: boolean; parts: number };

const MAX_TRIES = 5;

/** Sends what is waiting. Safe to run twice at once: a row is claimed by one of them. */
export async function sendAppNews(): Promise<number> {
  const events = await sql<Waiting>(
    `WITH claimed AS (
       UPDATE app_events SET sent_at = now(), attempts = attempts + 1
        WHERE id IN (SELECT id FROM app_events WHERE sent_at IS NULL AND attempts < ${MAX_TRIES} AND created_at > now() - interval '1 day' ORDER BY id LIMIT 50 FOR UPDATE SKIP LOCKED)
        RETURNING id, order_id, kind, ref)
     SELECT c.id::text, c.order_id, c.kind, c.ref, o.number, o.customer_id,
            (o.status = 'cancelled') AS whole_cancelled,
            ((SELECT count(*) FROM vendor_orders v WHERE v.order_id = o.id)
              + (SELECT count(*) FROM (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.product_kind = 'house' LIMIT 1) h))::int AS parts
       FROM claimed c JOIN orders o ON o.id = c.order_id ORDER BY c.id`,
  );
  // Cancelling a whole order also cancels each seller's part: that is one piece of news, not several.
  const told = new Set<string>();
  const news = events.filter((e) => {
    if (e.kind !== "cancelled" || !e.whole_cancelled) return true;
    return !told.has(e.order_id) && Boolean(told.add(e.order_id));
  });
  const customers = [...new Set(news.map((e) => e.customer_id).filter((c): c is string => c !== null))];
  if (!customers.length) return 0;
  const phones = await sql<{ token: string; customer_id: string }>("SELECT token, customer_id FROM app_push_tokens WHERE customer_id = ANY($1)", [customers]);
  const messages = news.flatMap((e) => {
    const part = e.ref !== "" && e.parts > 1 && !(e.kind === "cancelled" && e.whole_cancelled);
    return phones
      .filter((p) => p.customer_id === e.customer_id)
      .map((p) => ({ to: p.token, ...pushText(e.kind, e.number, part), data: { url: `/orders/${e.number}` }, channelId: "orders", priority: "high" as const, sound: "default" as const }));
  });
  if (!messages.length) return 0;
  if (printOnly()) {
    for (const m of messages) console.info(`[push:dev] ${m.title} · ${m.body}`);
    return messages.length;
  }
  try {
    for (let i = 0; i < messages.length; i += 100) {
      const batch = messages.slice(i, i + 100);
      const tickets = await expo<Ticket[]>("/send", batch);
      await keep(tickets, batch.map((m) => m.to));
    }
  } catch (err) {
    console.error("[push] not sent:", err instanceof Error ? err.message : "unknown error");
    // Expo couldn't be reached. Back in the queue, for the next change or the hourly run.
    await sql("UPDATE app_events SET sent_at = NULL WHERE id = ANY($1::bigint[])", [events.map((e) => e.id)]);
  }
  return messages.length;
}

/** Forgets phones that are gone; remembers the rest of the tickets for the receipt check. */
async function keep(tickets: Ticket[], tokens: string[]): Promise<void> {
  for (const [i, t] of tickets.entries()) {
    const token = tokens[i];
    if (t.status === "ok") await sql("INSERT INTO app_push_tickets (id, token) VALUES ($1, $2) ON CONFLICT DO NOTHING", [t.id, token]);
    else if (t.details?.error === "DeviceNotRegistered") await sql("DELETE FROM app_push_tokens WHERE token = $1", [token]);
    else console.error("[push] refused:", t.details?.error ?? t.message);
  }
}

/** Google's and Apple's own answers, a while later: an app that was removed shows up here. */
export async function checkReceipts(): Promise<void> {
  if (printOnly()) return;
  const waiting = await sql<{ id: string; token: string }>("SELECT id, token FROM app_push_tickets WHERE created_at < now() - interval '15 minutes' ORDER BY created_at LIMIT 900");
  if (!waiting.length) return;
  const receipts = await expo<Record<string, { status: string; message?: string; details?: { error?: string } }>>("/getReceipts", { ids: waiting.map((w) => w.id) });
  for (const w of waiting) {
    const r = receipts[w.id];
    if (r?.details?.error === "DeviceNotRegistered") await sql("DELETE FROM app_push_tokens WHERE token = $1", [w.token]);
    else if (r?.status === "error") console.error("[push] not delivered:", r.details?.error ?? r.message);
  }
  // Expo keeps receipts for a day; one that never came won't come any more.
  await sql("DELETE FROM app_push_tickets WHERE id = ANY($1) OR created_at < now() - interval '1 day'", [waiting.filter((w) => receipts[w.id]).map((w) => w.id)]);
}

let running = false;
/** After the answer has gone out. A failure is only logged: the change itself is done. */
export function sendAppNewsSoon(): void {
  if (running) return;
  running = true;
  const task = async () => {
    try {
      await sendAppNews();
    } catch (err) {
      console.error("[push]", err instanceof Error ? err.message : err);
    } finally {
      running = false;
    }
  };
  try {
    after(task);
  } catch {
    void task(); // outside a request
  }
}
