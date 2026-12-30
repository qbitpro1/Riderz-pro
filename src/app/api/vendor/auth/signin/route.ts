import { sqlOne } from "@/lib/db/client";
import { isDevLogin } from "@/lib/dev-login";
import { ApiError, clientIp, guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";
import { decoyHash, verifyPassword } from "@/lib/server/security";
import { startSession } from "@/lib/server/session";
import { audit, toVendorSelf, type VendorRow } from "@/lib/server/vendors";
import { doorOf, vendorHome } from "@/lib/vendor/types";
import { emailSchema, mobileSchema, signInSchema } from "@/lib/vendor/validators";

export const dynamic = "force-dynamic";

/** Sign in with email or mobile + password. One generic error for every failure. */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  const ip = clientIp(req);
  await rateLimit(`signin-ip:${ip}`, 30, 15 * 60);
  const { identifier, password, door } = await readJson(req, signInSchema);

  const asEmail = emailSchema.safeParse(identifier);
  const asMobile = mobileSchema.safeParse(identifier);
  const key = asEmail.success ? asEmail.data : asMobile.success ? asMobile.data : identifier.toLowerCase();
  await rateLimit(`signin-id:${key}`, 8, 15 * 60);

  // Development only (src/lib/dev-login.ts): the shared dev login opens Riderzpro's own store, or at the Offline Store the demo shop.
  if (isDevLogin(identifier, password)) {
    const dev = await sqlOne<VendorRow>(
      door === "store"
        ? "SELECT * FROM vendors WHERE store_only AND status = 'draft' ORDER BY (slug = 'indus-enterprises') DESC, created_at LIMIT 1"
        : "SELECT * FROM vendors WHERE status = 'approved' ORDER BY house DESC, approved_at LIMIT 1",
    );
    if (!dev) throw new ApiError(404, "no_store", door === "store" ? "No Offline Store in this local database yet." : "No approved seller in this local database yet.");
    await startSession(dev.id, req.headers.get("user-agent"));
    return ok({ next: vendorHome(toVendorSelf(dev)) });
  }

  const row = asEmail.success
    ? await sqlOne<VendorRow>("SELECT * FROM vendors WHERE lower(email) = $1", [asEmail.data])
    : asMobile.success
      ? await sqlOne<VendorRow>("SELECT * FROM vendors WHERE mobile = $1", [asMobile.data])
      : null;

  // Always run one password check so response time does not reveal whether the account exists.
  const valid = await verifyPassword(password, row?.password_hash ?? (await decoyHash()));
  if (!row || !valid) {
    throw new ApiError(401, "bad_credentials", "That email/mobile and password do not match.");
  }
  const vendor = toVendorSelf(row);
  // Told only to somebody who knows the password.
  if (doorOf(vendor) !== door) {
    throw new ApiError(
      409,
      "wrong_door",
      vendor.storeOnly ? "This login is for the Offline Store. Please sign in on the Offline Store page." : "This login is for selling on the Riderzpro website. Please sign in on the online seller page.",
    );
  }
  await audit({ type: "vendor", id: row.id }, "vendor.signin", { vendorId: row.id, ip });
  await startSession(row.id, req.headers.get("user-agent"));
  return ok({ next: vendorHome(vendor) });
});
