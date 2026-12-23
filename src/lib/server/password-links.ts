import "server-only";

import { headers } from "next/headers";
import type { AdminSelf } from "@/lib/admin/roles";
import { sqlOne, transaction } from "@/lib/db/client";
import { startCustomerSession } from "./customers";
import { ApiError, rateLimit } from "./http";
import { siteUrl } from "./order-emails";
import { hashPassword, newId, newToken, sha256 } from "./security";
import { audit } from "./vendors";

/**
 * A FORGOTTEN CUSTOMER PASSWORD
 *
 * While no codes can be sent by SMS or email, a customer who forgot their password calls us. A team
 * member (owner or support) checks who they are by ringing the number on the account, makes a link on
 * Admin → Customers and sends it to them. The link works once, for 30 minutes; making another one ends
 * it. Only its hash is stored, so it can't be shown again. Using it sets the password and signs every
 * device out. Making and using one are both in the audit log.
 *
 * The secret stands after "#", which browsers don't send: it is in no server log and no referrer.
 */
const LINK_MINUTES = 30;

export async function createPasswordLink(by: AdminSelf, customerId: string, ip: string): Promise<{ link: string; minutes: number }> {
  await rateLimit(`cust-link-by:${by.id}`, 20, 60 * 60);
  await rateLimit(`cust-link-for:${customerId}`, 5, 60 * 60);
  const token = newToken();
  await transaction(async (q) => {
    const c = (await q<{ id: string }>("SELECT id FROM customers WHERE id = $1 FOR UPDATE", [customerId]))[0];
    if (!c) throw new ApiError(404, "not_found", "This customer no longer exists.");
    await q("UPDATE customer_password_links SET revoked_at = now() WHERE customer_id = $1 AND used_at IS NULL AND revoked_at IS NULL", [customerId]);
    await q(
      `INSERT INTO customer_password_links (id, customer_id, token_hash, created_by, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))`,
      [newId("cpl"), customerId, sha256(token), by.email, LINK_MINUTES],
    );
    await audit({ type: "admin", id: by.email }, "customer.password_link", { detail: { customerId }, ip }, q);
  });
  // The live site in production; this local site's own address in development.
  const local = process.env.NODE_ENV !== "production" ? (await headers()).get("origin") : null;
  return { link: `${local || siteUrl()}/account/new-password#${token}`, minutes: LINK_MINUTES };
}

/** Sets the password with a link, ends every session of that customer and signs this browser in. */
export async function redeemPasswordLink(token: string, password: string, userAgent: string | null, ip: string): Promise<void> {
  await rateLimit(`cust-link-ip:${ip}`, 10, 15 * 60);
  const gone = () => new ApiError(410, "link_gone", "This link has expired or was already used. Call us and we'll send you a new one.");
  // Before the slow password hash: a made-up link costs nothing.
  if (!(await sqlOne("SELECT 1 AS ok FROM customer_password_links WHERE token_hash = $1 AND used_at IS NULL AND revoked_at IS NULL AND expires_at > now()", [sha256(token)]))) throw gone();
  const hash = await hashPassword(password);
  const customerId = await transaction(async (q) => {
    const l = (
      await q<{ id: string; customer_id: string }>(
        "UPDATE customer_password_links SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND revoked_at IS NULL AND expires_at > now() RETURNING id, customer_id",
        [sha256(token)],
      )
    )[0];
    if (!l) throw gone();
    await q("UPDATE customers SET password_hash = $2, updated_at = now() WHERE id = $1", [l.customer_id, hash]);
    await q("DELETE FROM customer_sessions WHERE customer_id = $1", [l.customer_id]);
    await audit({ type: "customer", id: l.customer_id }, "customer.password_reset", { detail: { link: l.id }, ip }, q);
    return l.customer_id;
  });
  await startCustomerSession(customerId, userAgent);
}
