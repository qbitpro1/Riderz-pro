import type { UsageEvent } from "@contract";
import { AppState, type AppStateStatus } from "react-native";
import { api } from "@/api/client";
import { readSaved, save } from "@/lib/storage";

/**
 * What the app tells us about itself: crashes, and how often things are done. Never who, never what was
 * typed. A crash is written to the phone first and sent at the next start, because a crashing app may not
 * live long enough to send anything.
 */

const FILE = "last-crash";
let screen = "";
/** The page's pattern ("/orders/[number]"), so no order number or search text ends up in a report. */
export const nowOn = (pattern: string): void => void (screen = pattern);

type Crash = { message: string; stack: string; screen: string };

const describe = (err: unknown): Crash => {
  const e = err instanceof Error ? err : new Error(String(err));
  return { message: `${e.name}: ${e.message}`.slice(0, 600), stack: (e.stack ?? "").slice(0, 6000), screen };
};

export function noteCrash(err: unknown): void {
  save(FILE, JSON.stringify(describe(err)));
}

/** Sends the last crash, if there was one. Kept until the server has it. */
export async function sendCrash(): Promise<void> {
  let crash: Crash | null;
  try {
    crash = JSON.parse(readSaved(FILE) ?? "null") as Crash | null;
  } catch {
    crash = null;
  }
  if (!crash?.message) return;
  try {
    await api("/health/crash", { method: "POST", body: crash });
    save(FILE, "null");
  } catch {
    // Next start.
  }
}

type Handler = (err: unknown, fatal?: boolean) => void;
type ErrorTools = { getGlobalHandler(): Handler; setGlobalHandler(h: Handler): void };

/** Notes a crash, then lets the phone handle it as it would have. */
export function watchForCrashes(): void {
  const tools = (globalThis as { ErrorUtils?: ErrorTools }).ErrorUtils;
  if (!tools || __DEV__) return;
  const before = tools.getGlobalHandler();
  tools.setGlobalHandler((err, fatal) => {
    if (fatal) noteCrash(err);
    before(err, fatal);
  });
}

/* ------------------------------------------------------------------ counts */

let counts: Partial<Record<UsageEvent, number>> = {};
let timer: ReturnType<typeof setTimeout> | null = null;
const EVERY_MS = 60_000;

export function count(event: UsageEvent): void {
  counts[event] = (counts[event] ?? 0) + 1;
  timer ??= setTimeout(() => void sendCounts(), EVERY_MS);
}

export async function sendCounts(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  const sending = counts;
  if (!Object.keys(sending).length) return;
  counts = {};
  try {
    await api("/health/usage", { method: "POST", body: { counts: sending } });
  } catch {
    // They are only counts: losing a few is better than keeping a list of what someone did.
  }
}

/** Once, when the app starts. Leaving the app sends what has been counted. */
export function startReporting(): () => void {
  watchForCrashes();
  count("open");
  void sendCrash();
  const sub = AppState.addEventListener("change", (s: AppStateStatus) => {
    if (s === "background") void sendCounts();
  });
  return () => sub.remove();
}
