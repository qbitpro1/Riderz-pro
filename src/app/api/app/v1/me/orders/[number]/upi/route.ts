import { PROOF_MAX_MB } from "@/lib/payments/upi";
import { appOk, appRoute, requireAppCustomer } from "@/lib/server/app/http";
import { appUpi, orderNumber } from "@/lib/server/app/orders";
import { ApiError, readForm } from "@/lib/server/http";
import { submitUpiProof } from "@/lib/server/upi";

export const dynamic = "force-dynamic";

/** POST multipart { file, reference? } → { upi }: the screenshot of the customer's UPI payment for their own order. */
export const POST = appRoute<{ params: Promise<{ number: string }> }>(async (req, { params }) => {
  const me = await requireAppCustomer(req);
  const number = orderNumber((await params).number);
  if (Number(req.headers.get("content-length") ?? 0) > (PROOF_MAX_MB + 1) * 1024 * 1024) throw new ApiError(413, "file_too_large", `The screenshot must be under ${PROOF_MAX_MB} MB.`);
  const form = await readForm(req);
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "no_file", "Choose the screenshot of your payment.", { file: "Choose the screenshot of your payment" });
  await submitUpiProof(me.id, number, file, String(form.get("reference") ?? "").slice(0, 80));
  return appOk({ upi: await appUpi(me.id, number) }, 201);
});
