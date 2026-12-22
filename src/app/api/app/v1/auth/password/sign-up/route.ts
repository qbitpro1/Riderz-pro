import { passwordSignUpSchema } from "@/lib/account/schemas";
import { appAgent, appOk, appRoute } from "@/lib/server/app/http";
import { signedIn } from "@/lib/server/app/sign-in";
import { signUpWithPassword } from "@/lib/server/customers";
import { ApiError, clientIp, rateLimit, readJson } from "@/lib/server/http";
import { passwordSignUpOpen } from "@/lib/server/otp";

export const dynamic = "force-dynamic";

/** POST { name, identifier, password } → 201 { token, customer, created: true }. Only where no code can be sent (config.signIn). */
export const POST = appRoute(async (req) => {
  await rateLimit(`cust-signup-ip:${clientIp(req)}`, 10, 60 * 60);
  const { name, identifier, password } = await readJson(req, passwordSignUpSchema);
  if (!passwordSignUpOpen(identifier.channel)) {
    throw new ApiError(409, "use_code", "Sign in with a code to open your account. You can add a password afterwards in Settings.");
  }
  return appOk(await signedIn(await signUpWithPassword({ id: identifier, name, password }, appAgent(req), "app"), true), 201);
});
