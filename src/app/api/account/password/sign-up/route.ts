import { ApiError, clientIp, guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";
import { signUpWithPassword } from "@/lib/server/customers";
import { passwordSignUpOpen } from "@/lib/server/otp";
import { passwordSignUpSchema } from "@/lib/account/schemas";

export const dynamic = "force-dynamic";

/**
 * POST { name, identifier, password } → 201 and a session cookie. Only for a mobile or email we can't
 * send a code to: where codes work, the first code opens the account and proves who owns the contact.
 */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  await rateLimit(`cust-signup-ip:${clientIp(req)}`, 10, 60 * 60);
  const { name, identifier, password } = await readJson(req, passwordSignUpSchema);
  if (!passwordSignUpOpen(identifier.channel)) {
    throw new ApiError(409, "use_code", "Sign in with a code to open your account. You can add a password afterwards in Settings.");
  }
  await signUpWithPassword({ id: identifier, name, password }, req.headers.get("user-agent"));
  return ok({ created: true }, 201);
});
