import "server-only";

import type { UsageEvent } from "@contract";
import { sql } from "@/lib/db/client";
import { alertServerError } from "@/lib/server/error-alerts";
import { sha256 } from "@/lib/server/security";
import { z } from "@/lib/zod";
import type { AppInfo } from "./http";

/**
 * HOW THE APP IS DOING
 *
 * Crash reports and daily counts, kept on our own server. The app sends no names, numbers or addresses;
 * `scrub` takes out anything that looks like one in case an error message quoted it.
 */

export const USAGE_EVENTS = ["open", "product", "search", "add", "checkout", "order", "payment_failed"] as const satisfies readonly UsageEvent[];

export function scrub(text: string): string {
  return text
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, "[email]")
    .replace(/Bearer\s+\S+/gi, "[token]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[token]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[number]");
}

const text = (max: number) => z.string().max(max * 2).transform((v) => scrub(v).slice(0, max));
export const crashSchema = z.object({ message: text(300), stack: text(3000).optional().default(""), screen: text(80).optional().default("") });
export const usageSchema = z.object({ counts: z.partialRecord(z.enum(USAGE_EVENTS), z.number().int().min(1).max(500)) });

/** The same fault is one row with a count: its message and the first lines of where it happened. */
export async function recordCrash(app: AppInfo, c: z.output<typeof crashSchema>): Promise<void> {
  const where = c.stack.split("\n").slice(0, 3).join("\n").replace(/:\d+/g, "");
  const row = await sql<{ count: number }>(
    `INSERT INTO app_crashes (fingerprint, message, stack, screen, platform, version) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (fingerprint) DO UPDATE SET count = app_crashes.count + 1, last_at = now(), version = EXCLUDED.version, screen = EXCLUDED.screen
     RETURNING count`,
    [sha256(`${app.platform}|${c.message}|${where}`), c.message, c.stack, c.screen, app.platform, app.version],
  );
  if (row[0]?.count === 1) alertServerError(`app ${app.platform}/${app.version} ${c.screen}: ${c.message}`);
}

export async function recordUsage(app: AppInfo, { counts }: z.output<typeof usageSchema>): Promise<void> {
  for (const [event, n] of Object.entries(counts)) {
    await sql(
      `INSERT INTO app_usage (day, event, platform, count) VALUES ((now() AT TIME ZONE 'Asia/Kolkata')::date, $1, $2, $3)
       ON CONFLICT (day, event, platform) DO UPDATE SET count = app_usage.count + EXCLUDED.count`,
      [event, app.platform, n],
    );
  }
}

export type AppHealth = {
  usage: { event: UsageEvent; today: number; week: number; month: number }[];
  crashes: { message: string; stack: string; screen: string; platform: string; version: string; count: number; firstAt: string; lastAt: string }[];
  phones: number;
};

export async function appHealth(): Promise<AppHealth> {
  const [usage, crashes, phones] = await Promise.all([
    sql<{ event: UsageEvent; today: string; week: string; month: string }>(
      `SELECT event, sum(count) FILTER (WHERE day = d.today) AS today, sum(count) FILTER (WHERE day > d.today - 7) AS week, sum(count) AS month
         FROM app_usage, (SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date AS today) d WHERE day > d.today - 30 GROUP BY event`,
    ),
    sql<{ message: string; stack: string; screen: string; platform: string; version: string; count: number; first_at: Date; last_at: Date }>("SELECT * FROM app_crashes ORDER BY last_at DESC LIMIT 50"),
    sql<{ n: number }>("SELECT count(*)::int AS n FROM app_push_tokens"),
  ]);
  return {
    usage: USAGE_EVENTS.map((event) => {
      const u = usage.find((x) => x.event === event);
      return { event, today: Number(u?.today ?? 0), week: Number(u?.week ?? 0), month: Number(u?.month ?? 0) };
    }),
    crashes: crashes.map((c) => ({ message: c.message, stack: c.stack, screen: c.screen, platform: c.platform, version: c.version, count: c.count, firstAt: new Date(c.first_at).toISOString(), lastAt: new Date(c.last_at).toISOString() })),
    phones: phones[0]?.n ?? 0,
  };
}
