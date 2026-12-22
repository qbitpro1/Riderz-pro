import { clientIp, guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";
import { signInWithPassword } from "@/lib/server/customers";
import { sha256 } from "@/lib/server/security";
import { passwordSignInSchema } from "@/lib/account/schemas";

export const dynamic = "force-dynamic";

/** POST { identifier, password } → a session cookie. */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  await rateLimit(`cust-pw-ip:${clientIp(req)}`, 30, 15 * 60);
  const { identifier, password } = await readJson(req, passwordSignInSchema);
  await rateLimit(`cust-pw-id:${sha256(identifier.target)}`, 8, 15 * 60);
  await signInWithPassword(identifier, password, req.headers.get("user-agent"));
  return ok({ signedIn: true });
});
