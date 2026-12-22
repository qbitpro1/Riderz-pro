import { sendCodeSchema } from "@/lib/account/schemas";
import { DEV_LOGIN_PASSWORD, isDevLogin } from "@/lib/dev-login";
import { appOk, appRoute } from "@/lib/server/app/http";
import { clientIp, rateLimit, readJson } from "@/lib/server/http";
import { sendOtp } from "@/lib/server/otp";

export const dynamic = "force-dynamic";

/**
 * POST { identifier } → { sent, channel }. The website's sign-in code, under the same limits: the counters
 * are shared, so the app is no way around them. In development the code comes back too.
 */
export const POST = appRoute(async (req) => {
  await rateLimit(`cust-code-ip:${clientIp(req)}`, 10, 10 * 60);
  const { identifier } = await readJson(req, sendCodeSchema);
  await rateLimit(`cust-code-to:${identifier.target}`, 5, 60 * 60);
  if (identifier.channel === "email" && isDevLogin(identifier.target, DEV_LOGIN_PASSWORD)) {
    return appOk({ sent: true, channel: identifier.channel, devCode: DEV_LOGIN_PASSWORD });
  }
  const code = await sendOtp({ vendorId: null, channel: identifier.channel, target: identifier.target, purpose: "customer_login" });
  return appOk({ sent: true, channel: identifier.channel, ...(process.env.NODE_ENV !== "production" ? { devCode: code } : {}) });
});
