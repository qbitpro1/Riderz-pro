import { clientIp, guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";
import { sendOtp } from "@/lib/server/otp";
import { DEV_LOGIN_PASSWORD, isDevLogin } from "@/lib/dev-login";
import { sendCodeSchema } from "@/lib/account/schemas";

export const dynamic = "force-dynamic";

/**
 * POST { identifier } → { sent: true }. Sends a sign-in code to a mobile or an email. The answer is
 * the same whether or not an account exists (the first verified code creates one).
 */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  await rateLimit(`cust-code-ip:${clientIp(req)}`, 10, 10 * 60);
  const { identifier } = await readJson(req, sendCodeSchema);
  await rateLimit(`cust-code-to:${identifier.target}`, 5, 60 * 60);
  // Development only: the shared dev login needs no code sent (its password is the code).
  if (identifier.channel === "email" && isDevLogin(identifier.target, DEV_LOGIN_PASSWORD)) {
    return ok({ sent: true, channel: identifier.channel, devCode: DEV_LOGIN_PASSWORD });
  }
  const code = await sendOtp({ vendorId: null, channel: identifier.channel, target: identifier.target, purpose: "customer_login" });
  return ok({ sent: true, channel: identifier.channel, ...(process.env.NODE_ENV !== "production" ? { devCode: code } : {}) });
});
