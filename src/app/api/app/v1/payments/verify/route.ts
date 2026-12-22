import { appOk, appRoute } from "@/lib/server/app/http";
import { clientIp, rateLimit, readJson } from "@/lib/server/http";
import { verifyCheckoutPayment } from "@/lib/server/payments";
import { z } from "@/lib/zod";

export const dynamic = "force-dynamic";

const schema = z.object({
  razorpay_order_id: z.string().regex(/^order_[A-Za-z0-9]{1,40}$/),
  razorpay_payment_id: z.string().regex(/^pay_[A-Za-z0-9]{1,40}$/),
  razorpay_signature: z.string().regex(/^[0-9a-fA-F]{64}$/),
});

/**
 * POST Razorpay's three values → { order: { number, total, paymentStatus, orderStatus, paidAfterCancel } }.
 * Razorpay's signature is the proof, so an app that was signed out meanwhile can still report its payment.
 */
export const POST = appRoute(async (req) => {
  const body = await readJson(req, schema, 4 * 1024);
  await rateLimit(`rzp-verify:${body.razorpay_order_id}`, 10, 10 * 60);
  await rateLimit(`rzp-verify-app:${clientIp(req)}`, 200, 10 * 60);
  const order = await verifyCheckoutPayment({
    razorpayOrderId: body.razorpay_order_id,
    razorpayPaymentId: body.razorpay_payment_id,
    razorpaySignature: body.razorpay_signature,
  });
  return appOk({ order });
});
