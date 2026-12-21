import "server-only";
import { sendEmail } from "./messaging";

/**
 * Emails a person when the server hits errors (instrumentation.ts → onRequestError). Set
 * ALERT_EMAIL (one address, or several separated by commas) and an email provider (Resend).
 *
 * The first error sends at once; errors in the next 15 minutes are counted and sent as one summary,
 * so a broken page can't flood the inbox. Only the method, path and error message are sent: never
 * request bodies, cookies or customer details.
 */

const WINDOW_MS = 15 * 60 * 1000;
const MAX_LINES = 20;

let lastSent = 0;
let held: string[] = [];
let heldCount = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

const recipients = () => (process.env.ALERT_EMAIL ?? "").split(",").map((s) => s.trim()).filter(Boolean);

async function send(lines: string[], total: number) {
  const to = recipients();
  if (!to.length) return;
  const site = process.env.NEXT_PUBLIC_SITE_URL || "the website";
  const subject = `[Riderzpro] ${total} server error${total === 1 ? "" : "s"} on ${site.replace(/^https?:\/\//, "")}`;
  const text = [
    `${total} server error${total === 1 ? "" : "s"} at ${new Date().toISOString()}:`,
    "",
    ...lines,
    ...(total > lines.length ? [`…and ${total - lines.length} more.`] : []),
    "",
    "The full log is on the server: pm2 logs riderzpro --err",
  ].join("\n");
  const html = `<pre style="font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap">${text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</pre>`;
  for (const addr of to) await sendEmail({ to: addr, subject, text, html }).catch(() => {});
}

function flush() {
  timer = null;
  if (!heldCount) return;
  const lines = held;
  const total = heldCount;
  held = [];
  heldCount = 0;
  lastSent = Date.now();
  void send(lines, total);
}

export function alertServerError(line: string, now = Date.now()): void {
  if (process.env.NODE_ENV !== "production" || !recipients().length) return;
  heldCount++;
  if (held.length < MAX_LINES) held.push(line);
  if (now - lastSent >= WINDOW_MS && !timer) {
    flush();
  } else if (!timer) {
    timer = setTimeout(flush, Math.max(0, lastSent + WINDOW_MS - now));
    timer.unref?.();
  }
}
