import { sendCodeSchema } from "@/lib/account/schemas";
import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { contactFree } from "@/lib/server/customers";
import { ApiError, rateLimit, readJson } from "@/lib/server/http";
import { sendOtp } from "@/lib/server/otp";

export const dynamic = "force-dynamic";

/** POST { identifier } → a code to a new mobile or email for this account (or to prove the one it has). */
export const POST = appRoute(async (req) => {
  const me = await requireAppCustomer(req);
  await rateLimit(`cust-contact:${me.id}`, 6, 60 * 60);
  const { identifier } = await readJson(req, sendCodeSchema);
  const mobile = identifier.channel === "mobile";
  if ((mobile ? me.mobile : me.email) === identifier.target && (mobile ? me.mobileVerified : me.emailVerified)) {
    throw new ApiError(400, "same", "That is already on your account.", { identifier: "That is already on your account." });
  }
  if (!(await contactFree(me.id, identifier))) {
    const what = mobile ? "mobile number" : "email";
    throw new ApiError(409, "taken", `That ${what} belongs to another Riderzpro account.`, { identifier: `That ${what} belongs to another account.` });
  }
  const code = await sendOtp({ vendorId: null, channel: identifier.channel, target: identifier.target, purpose: "customer_contact" });
  return appOk({ sent: true, channel: identifier.channel, ...(process.env.NODE_ENV !== "production" ? { devCode: code } : {}) });
});
