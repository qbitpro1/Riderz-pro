import { sql, sqlOne } from "@/lib/db/client";
import { ApiError, clientIp, guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";
import { freeSlugForNewShop } from "@/lib/server/onboarding";
import { hashPassword, newId } from "@/lib/server/security";
import { startSession } from "@/lib/server/session";
import { audit } from "@/lib/server/vendors";
import { vendorHome } from "@/lib/vendor/types";
import { signUpSchema } from "@/lib/vendor/validators";

export const dynamic = "force-dynamic";

const nameTaken = () =>
  new ApiError(409, "name_taken", "That shop name is taken.", { storeName: "That shop name is taken. Try another, like adding your area." });

/**
 * Create a seller account (status draft) and sign it in. `door` says which kind: an Offline Store ("store"), open
 * straight away for its own shop, or an online seller, who goes on to KYC.
 */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  const ip = clientIp(req);
  await rateLimit(`signup:${ip}`, 10, 60 * 60);
  const body = await readJson(req, signUpSchema);

  const clash = await sql<{ id: string }>("SELECT id FROM vendors WHERE lower(email) = $1 OR mobile = $2 LIMIT 1", [
    body.email,
    body.mobile,
  ]);
  if (clash.length) {
    throw new ApiError(409, "exists", "A seller account with this email or mobile already exists. Sign in instead.");
  }

  if (await sqlOne("SELECT 1 AS x FROM vendors WHERE lower(store_name) = lower($1)", [body.storeName])) throw nameTaken();

  const id = newId("ven");
  const slug = await freeSlugForNewShop(id, body.storeName);
  try {
    await sql(
      `INSERT INTO vendors (id, email, mobile, password_hash, full_name, business_type, store_name, slug, city, store_only)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [id, body.email, body.mobile, await hashPassword(body.password), body.fullName, body.businessType, body.storeName, slug, body.city, body.door === "store"],
    );
  } catch (err) {
    // Two sign-ups racing for the same shop name, email or mobile: the unique indexes decide.
    if ((err as { code?: string }).code === "23505") {
      if (await sqlOne("SELECT 1 AS x FROM vendors WHERE lower(store_name) = lower($1) OR slug = $2", [body.storeName, slug])) throw nameTaken();
      throw new ApiError(409, "exists", "A seller account with this email or mobile already exists. Sign in instead.");
    }
    throw err;
  }
  await audit({ type: "vendor", id }, "vendor.signup", { vendorId: id, ip });
  await startSession(id, req.headers.get("user-agent"));
  return ok({ next: vendorHome({ status: "draft", storeOnly: body.door === "store" }) }, 201);
});
