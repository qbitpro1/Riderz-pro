import { PROOF_MAX_MB } from "@/lib/payments/upi";
import { requireCustomer } from "@/lib/server/customers";
import { ApiError, guardMutation, ok, readForm, route } from "@/lib/server/http";
import { submitUpiProof, upiForCustomer, upiQrFor } from "@/lib/server/upi";

export const dynamic = "force-dynamic";

/** GET → a PNG: the QR code that pays exactly this order, for the customer it belongs to, while it waits for its money. */
export const GET = route(async (_req: Request, { params }: { params: Promise<{ number: string }> }) => {
  const me = await requireCustomer();
  const png = await upiQrFor(me.id, (await params).number.toUpperCase());
  if (!png) throw new ApiError(404, "not_found", "There is nothing to pay on this order.");
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
});

/** POST multipart { file, reference? } → { upi }: the screenshot of the customer's UPI payment for their own order. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ number: string }> }) => {
  guardMutation(req);
  const me = await requireCustomer();
  if (Number(req.headers.get("content-length") ?? 0) > (PROOF_MAX_MB + 1) * 1024 * 1024) throw new ApiError(413, "file_too_large", `The screenshot must be under ${PROOF_MAX_MB} MB.`);
  const number = (await params).number.toUpperCase();
  const form = await readForm(req);
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "no_file", "Choose the screenshot of your payment.", { file: "Choose the screenshot of your payment" });
  await submitUpiProof(me.id, number, file, String(form.get("reference") ?? "").slice(0, 80));
  return ok({ upi: await upiForCustomer(me.id, number) }, 201);
});
