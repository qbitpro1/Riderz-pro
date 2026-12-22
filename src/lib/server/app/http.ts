import "server-only";

import { createHash } from "node:crypto";
import type { CustomerSelf } from "@/lib/account/types";
import { customerForToken } from "@/lib/server/customers";
import { ApiError, fail } from "@/lib/server/http";
import { sendAppNewsSoon } from "./push";

/**
 * THE BUYER APP'S API (/api/app/v1)
 *
 * Every route goes through `appRoute`. Unlike the website's routes these never look at cookies: who is
 * asking comes only from `Authorization: Bearer <token>`. A browser never adds that header by itself, so
 * the website's cross-site check (guardMutation) has nothing to protect here, and an app has no Origin
 * to pass it with.
 *
 * `X-Riderzpro-App: android/1.2.0` is required. It tells support and the logs which version is asking;
 * it is not a security check, since anyone can send it.
 */

const APP_HEADER = /^(android|ios)\/(\d{1,4}\.\d{1,4}\.\d{1,4})$/;

export type AppInfo = { platform: "android" | "ios"; version: string };

export function appInfo(req: Request): AppInfo {
  const m = APP_HEADER.exec(req.headers.get("x-riderzpro-app") ?? "");
  if (!m) throw new ApiError(400, "app_header", "Please update the Riderzpro app.");
  return { platform: m[1] as AppInfo["platform"], version: m[2] };
}

/** What a session is remembered as: "Riderzpro app android/1.2.0". */
export const appAgent = (req: Request): string => {
  const a = appInfo(req);
  return `Riderzpro app ${a.platform}/${a.version}`;
};

export function bearerToken(req: Request): string | null {
  const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(req.headers.get("authorization") ?? "");
  return m ? m[1] : null;
}

/** The signed-in customer, or null for a guest. An old or ended token is a guest too. */
export async function appCustomer(req: Request): Promise<CustomerSelf | null> {
  const token = bearerToken(req);
  return token ? customerForToken(token, "app") : null;
}

export async function requireAppCustomer(req: Request): Promise<CustomerSelf> {
  const me = await appCustomer(req);
  if (!me) throw new ApiError(401, "signed_out", "Please sign in to continue.");
  return me;
}

/** Checks the app header, and turns every thrown error into the API's JSON answer. */
export function appRoute<C = unknown>(fn: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      appInfo(req);
      const res = await fn(req, ctx);
      if (req.method !== "GET" && res.ok) sendAppNewsSoon();
      return res;
    } catch (err) {
      return fail(err);
    }
  };
}

/** A personal answer: never stored anywhere on the way. */
export const appOk = (data: object = {}, status = 200): Response =>
  Response.json({ ok: true, ...data }, { status, headers: { "Cache-Control": "private, no-store" } });

/**
 * An answer that is the same for everyone. The phone may reuse it for `seconds`; after that it asks with
 * the ETag it has, and gets an empty "not changed" when nothing moved.
 */
export function appCached(req: Request, data: object, seconds = 60): Response {
  const body = JSON.stringify({ ok: true, ...data });
  const etag = `W/"${createHash("sha1").update(body).digest("base64url")}"`;
  const headers = { "Cache-Control": `public, max-age=${seconds}`, ETag: etag };
  const known = (req.headers.get("if-none-match") ?? "").split(",").map((v) => v.trim().replace(/-gzip"$/, '"'));
  if (known.includes(etag)) return new Response(null, { status: 304, headers });
  return new Response(body, { headers: { ...headers, "Content-Type": "application/json" } });
}
