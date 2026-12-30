import "server-only";

import { statfs } from "node:fs/promises";
import { freemem, totalmem } from "node:os";
import { sql, sqlOne } from "@/lib/db/client";
import { countedPath, deviceOf, isBot, sourceOf, type Device } from "@/lib/visits";
import { z } from "@/lib/zod";
import { scrub } from "./app/health";
import { checkConfig } from "./config-check";
import { paysUpi } from "@/lib/payments/ways";
import { sha256 } from "./security";

/**
 * ADMIN → WEBSITE: is the site well, and who visits
 *
 * Visits are counted on our own server, without cookies and without anything about the person: a visitor is a hash
 * of the day, a server secret, the address and the browser, so the same person is one visitor for a day and a new
 * one tomorrow, and nobody can work back from it. Kept VISIT_DAYS days (housekeeping.ts).
 */

export const VISIT_DAYS = 90;
const DAY = "(at AT TIME ZONE 'Asia/Kolkata')::date";
const TODAY = "(now() AT TIME ZONE 'Asia/Kolkata')::date";

export const visitSchema = z.object({
  path: z.string().max(300),
  referrer: z.string().max(500).optional(),
  first: z.boolean().optional(),
  ms: z.number().int().min(0).max(120_000).optional(),
});

export async function recordVisit(v: z.output<typeof visitSchema>, from: { ip: string; userAgent: string; host: string }): Promise<void> {
  const path = countedPath(v.path);
  if (!path || isBot(from.userAgent)) return;
  const day = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const visitor = sha256(`${day}|${process.env.VENDOR_DATA_KEY ?? "dev"}|${from.ip}|${from.userAgent}`).slice(0, 24);
  await sql("INSERT INTO site_visits (visitor, path, source, device, load_ms) VALUES ($1,$2,$3,$4,$5)", [
    visitor, path, v.first ? sourceOf(v.referrer ?? "", from.host) : null, deviceOf(from.userAgent), v.ms ?? null,
  ]);
}

/** Something broke on the server. Never throws and never waits for: a database that is down can't write it either. */
export async function recordSiteError(message: string, place: string): Promise<void> {
  try {
    const text = scrub(message).slice(0, 300);
    const where = scrub(place).slice(0, 120);
    await sql(
      `INSERT INTO site_errors (fingerprint, message, place) VALUES ($1,$2,$3)
       ON CONFLICT (fingerprint) DO UPDATE SET count = site_errors.count + 1, last_at = now()`,
      [sha256(`${where}|${text.replace(/\d+/g, "#")}`), text, where],
    );
  } catch {
    /* the log has it */
  }
}

/* -------------------------------------------------------------- the page */

export type VisitCounts = { visitors: number; views: number; orders: number; accounts: number };
export type Visits = {
  now: number;
  today: VisitCounts;
  yesterday: VisitCounts;
  week: VisitCounts;
  month: VisitCounts;
  days: { day: string; visitors: number; views: number }[];
  pages: { path: string; views: number }[];
  sources: { source: string; visitors: number }[];
  devices: { device: Device; visitors: number }[];
  /** Since when visits are counted (ISO), or null: none yet. */
  since: string | null;
};

const COUNTS = (from: string, to: string) => `
  (SELECT count(*) FROM (SELECT DISTINCT visitor FROM site_visits WHERE ${DAY} BETWEEN ${from} AND ${to}) v)::int AS visitors,
  (SELECT count(*) FROM site_visits WHERE ${DAY} BETWEEN ${from} AND ${to})::int AS views,
  (SELECT count(*) FROM orders WHERE channel <> 'store' AND status <> 'cancelled' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from} AND ${to})::int AS orders,
  (SELECT count(*) FROM customers WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from} AND ${to})::int AS accounts`;
const counts = async (from: string, to: string) => (await sqlOne<VisitCounts>(`SELECT ${COUNTS(from, to)}`))!;

export async function siteVisits(): Promise<Visits> {
  const month = `at > now() - interval '31 days' AND ${DAY} > ${TODAY} - 30`;
  const [now, today, yesterday, week, monthly, days, pages, sources, devices, first] = await Promise.all([
    sqlOne<{ n: number }>("SELECT count(DISTINCT visitor)::int AS n FROM site_visits WHERE at > now() - interval '5 minutes'"),
    counts(TODAY, TODAY),
    counts(`${TODAY} - 1`, `${TODAY} - 1`),
    counts(`${TODAY} - 6`, TODAY),
    counts(`${TODAY} - 29`, TODAY),
    sql<{ day: string; visitors: number; views: number }>(
      `SELECT to_char(d, 'YYYY-MM-DD') AS day, count(DISTINCT v.visitor)::int AS visitors, count(v.id)::int AS views
         FROM generate_series(${TODAY} - 13, ${TODAY}, interval '1 day') d LEFT JOIN site_visits v ON (v.at AT TIME ZONE 'Asia/Kolkata')::date = d::date
        GROUP BY d ORDER BY d DESC`,
    ),
    sql<{ path: string; views: number }>(`SELECT path, count(*)::int AS views FROM site_visits WHERE ${month} GROUP BY path ORDER BY views DESC, path LIMIT 12`),
    sql<{ source: string; visitors: number }>(`SELECT source, count(DISTINCT visitor)::int AS visitors FROM site_visits WHERE ${month} AND source IS NOT NULL GROUP BY source ORDER BY visitors DESC, source LIMIT 10`),
    sql<{ device: Device; visitors: number }>(`SELECT device, count(DISTINCT visitor)::int AS visitors FROM site_visits WHERE ${month} GROUP BY device ORDER BY visitors DESC`),
    sqlOne<{ at: Date | null }>("SELECT min(at) AS at FROM site_visits"),
  ]);
  return { now: now?.n ?? 0, today, yesterday, week, month: monthly, days, pages, sources, devices, since: first?.at ? new Date(first.at).toISOString() : null };
}

export type State = "good" | "watch" | "bad";
export type Check = { name: string; state: State; value: string; note?: string };
export type SiteError = { message: string; place: string; count: number; lastAt: string };

const gb = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1)} GB`;

export async function siteHealth(): Promise<{ checks: Check[]; services: { name: string; on: boolean }[]; errors: SiteError[] }> {
  const start = performance.now();
  const db = await sqlOne("SELECT 1 AS ok").then(() => Math.round(performance.now() - start), () => null);
  const [errors, load, size, disk] = await Promise.all([
    sql<{ message: string; place: string; count: number; last_at: Date }>("SELECT message, place, count, last_at FROM site_errors ORDER BY last_at DESC LIMIT 20").catch(() => []),
    sqlOne<{ ms: number | null; n: number }>("SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY load_ms)::int AS ms, count(load_ms)::int AS n FROM site_visits WHERE at > now() - interval '7 days'").catch(() => null),
    sqlOne<{ bytes: string }>("SELECT pg_database_size(current_database()) AS bytes").catch(() => null),
    statfs(process.cwd()).then((s) => ({ free: s.bavail * s.bsize, all: s.blocks * s.bsize }), () => null),
  ]);
  const dayAgo = Date.now() - 24 * 3600_000;
  const recent = errors.filter((e) => new Date(e.last_at).getTime() > dayAgo).length;
  const up = process.uptime();
  const checks: Check[] = [
    { name: "Website", state: "good", value: "Running", note: `Since the last restart: ${up > 172_800 ? `${Math.floor(up / 86_400)} days` : up > 7200 ? `${Math.floor(up / 3600)} hours` : `${Math.max(1, Math.floor(up / 60))} min`}` },
    db === null
      ? { name: "Database", state: "bad", value: "Not answering", note: "Orders and sign-in don't work until it is back." }
      : { name: "Database", state: db > 500 ? "watch" : "good", value: `Answers in ${db} ms`, note: size ? `Holds ${gb(Number(size.bytes))}` : undefined },
    { name: "Errors, last 24 hours", state: recent === 0 ? "good" : recent > 5 ? "bad" : "watch", value: recent === 0 ? "None" : `${recent} kind${recent === 1 ? "" : "s"}`, note: recent ? "Listed below." : undefined },
    load?.ms != null && load.n > 0
      ? { name: "Page loading time", state: load.ms > 6000 ? "bad" : load.ms > 3500 ? "watch" : "good", value: `${(load.ms / 1000).toFixed(1)} seconds`, note: "Half of visits in the last 7 days load faster than this." }
      : { name: "Page loading time", state: "good", value: "No visits measured yet" },
  ];
  if (disk) checks.push({ name: "Server space", state: disk.free < 2 * 1024 ** 3 ? "bad" : disk.free < 5 * 1024 ** 3 ? "watch" : "good", value: `${gb(disk.free)} free`, note: disk.free < 5 * 1024 ** 3 ? "A new version needs 5 GB free." : `Of ${gb(disk.all)}` });
  checks.push({ name: "Server memory", state: "good", value: `${gb(totalmem())} in all`, note: `${gb(process.memoryUsage().rss)} used by the website, ${gb(freemem())} unused` });
  const { features } = checkConfig();
  return {
    checks,
    services: [
      { name: "UPI payment", on: paysUpi() },
      { name: "Google sign-in", on: features.googleSignIn },
      { name: "Hourly clean-up", on: features.cron },
      { name: "Emails", on: features.email },
      { name: "SMS codes", on: features.sms },
      { name: "Error alerts by email", on: features.errorAlerts && features.email },
    ],
    errors: errors.map((e) => ({ message: e.message, place: e.place, count: e.count, lastAt: new Date(e.last_at).toISOString() })),
  };
}
