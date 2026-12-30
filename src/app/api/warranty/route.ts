import { clientIp, guardMutation, ok, rateLimit, readJson, route } from "@/lib/server/http";
import { registerProduct } from "@/lib/server/warranty";
import { registrationSchema } from "@/lib/warranty/schema";

export const dynamic = "force-dynamic";

/** POST { name, mobile, product, productName?, vehicle, boughtFrom, orderRef?, boughtOn, offers } → 201 { registration }. No sign-in needed. */
export const POST = route(async (req: Request) => {
  guardMutation(req);
  await rateLimit(`warranty:${clientIp(req)}`, 30, 10 * 60);
  const input = await readJson(req, registrationSchema, 4 * 1024);
  await rateLimit(`warranty-phone:${input.mobile}`, 10, 24 * 60 * 60);
  return ok({ registration: await registerProduct(input) }, 201);
});
