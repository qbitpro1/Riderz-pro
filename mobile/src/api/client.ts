import Constants from "expo-constants";
import { Platform } from "react-native";
import { useSession } from "@/stores/session";
import type { AppFailure, AppImage } from "@contract";

const LIVE = "https://riderzpro.com";

/** Development: the Mac the app was loaded from (metro.config.js passes the calls on). Otherwise the live site. */
function baseUrl(): string {
  if (!__DEV__) return LIVE;
  if (Platform.OS === "web") return "";
  const host = Constants.expoConfig?.hostUri;
  return host ? `http://${host.split("/")[0]}` : LIVE;
}
export const BASE = baseUrl();

const APP = `${Platform.OS === "ios" ? "ios" : "android"}/${Constants.expoConfig?.version ?? "0.0.0"}`;
const TIMEOUT_MS = 15_000;
/** A picture on a slow connection takes longer. */
const UPLOAD_MS = 90_000;

/** `kind` decides what the shopper is told: check your connection, back in a few minutes, or the server's own words. */
export class ApiFailure extends Error {
  constructor(
    readonly kind: "offline" | "maintenance" | "refused" | "broken",
    message: string,
    readonly status = 0,
    readonly code = "",
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiFailure";
  }
}

type Options = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; /** A file to send instead of `body`. */ form?: FormData; signal?: AbortSignal; /** The key that makes a repeated order the same order. */ once?: string };

export async function api<T>(path: string, { method = "GET", body, form, signal, once }: Options = {}): Promise<T> {
  const token = useSession.getState().session?.token;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), form ? UPLOAD_MS : TIMEOUT_MS);
  const cancel = () => stop.abort();
  signal?.addEventListener("abort", cancel);
  let res: Response;
  let data: unknown;
  try {
    res = await fetch(`${BASE}/api/app/v1${path}`, {
      method,
      signal: stop.signal,
      headers: { "X-Riderzpro-App": APP, Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(once ? { "Idempotency-Key": once } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    data = await res.json().catch((err: unknown) => {
      if (stop.signal.aborted) throw err; // too slow, or the screen moved on: not an answer from the server
      return null;
    });
  } catch (err) {
    if (signal?.aborted) throw err; // the screen moved on; nobody is waiting
    throw new ApiFailure("offline", "Check your internet connection and try again.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
  if (res.ok && data !== null && (data as { ok?: boolean }).ok) return data as T;
  const f = data as Partial<AppFailure> | null;
  // The session ended (another phone chose "sign out everywhere", or 60 days without use). The cart stays.
  if (res.status === 401 && f?.error === "signed_out" && token && useSession.getState().session?.token === token) useSession.getState().end();
  if (res.status === 502 || res.status === 503 || res.status === 504) throw new ApiFailure("maintenance", "Riderzpro will be back in a few minutes.", res.status, f?.error);
  if (res.status >= 500 || !f?.message) throw new ApiFailure("broken", "Something went wrong on our side. Please try again.", res.status, f?.error);
  throw new ApiFailure("refused", f.message, res.status, f.error, f.fields);
}

/* ----------------------------------------------------------------- photos */

/** The widths the server makes (config.imageWidths). Fixed for a version of the app: a new one is only ever added. */
const WIDTHS = [128, 256, 420, 640, 828, 1200];

/** The address of a photo at least as sharp as `points` wide on this phone, and never larger than needed. */
export function photo(image: AppImage, points: number, density: number): string {
  // Past 2 pixels per point nobody sees the difference on a small photo, and the file doubles.
  const need = points * Math.min(density, points > 200 ? 3 : 2);
  const width = WIDTHS.find((w) => w >= need) ?? WIDTHS[WIDTHS.length - 1]!;
  const url = image.url.replaceAll("{w}", String(width));
  return url.startsWith("http") ? url : BASE + url;
}
