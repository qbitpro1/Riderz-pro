import { gstinProblem } from "@/lib/vendor/validators";
import "server-only";

import { paysCash, paysUpi } from "@/lib/payments/ways";
import { speechConfigWarning, speechProvider } from "@/lib/server/speech-to-text";

/**
 * PRODUCTION SETTINGS CHECK
 *
 * `checkConfig()` sorts every setting into problems (the site must not start), warnings (a part of
 * the site stays off or is less safe) and the features that are on. Run at server start
 * (src/instrumentation.ts) and reported by /api/health. Values are never logged, only names.
 */

const env = (k: string) => process.env[k]?.trim() || "";

export type ConfigReport = {
  problems: string[];
  warnings: string[];
  features: { payments: boolean; paymentWebhook: boolean; email: boolean; sms: boolean; assistant: boolean; speechToText: boolean; cron: boolean; googleSignIn: boolean; errorAlerts: boolean };
};

export function checkConfig(): ConfigReport {
  const problems: string[] = [];
  const warnings: string[] = [];

  if (!env("DATABASE_URL")) problems.push("DATABASE_URL is not set (orders, accounts and sellers need the database).");
  else if (!/^postgres(ql)?:\/\//.test(env("DATABASE_URL"))) problems.push("DATABASE_URL must be a postgres:// connection string.");

  const key = env("VENDOR_DATA_KEY");
  if (!key) problems.push("VENDOR_DATA_KEY is not set (sellers' bank details and PAN can't be stored).");
  else if (Buffer.from(key, "base64").length !== 32) problems.push("VENDOR_DATA_KEY must be 32 bytes, base64 (openssl rand -base64 32).");

  if (!env("ADMIN_USER") || !env("ADMIN_PASSWORD")) warnings.push("ADMIN_USER / ADMIN_PASSWORD not set: nobody can sign in to /admin for the first time.");
  else if (env("ADMIN_PASSWORD").length < 16) warnings.push("ADMIN_PASSWORD is shorter than 16 characters.");
  if (!env("NEXT_PUBLIC_SITE_URL")) warnings.push("NEXT_PUBLIC_SITE_URL not set: links in emails and SMS use https://riderzpro.com.");
  if (env("OTP_SEND_IN_DEV")) warnings.push("OTP_SEND_IN_DEV is set; it is for local testing only (ignored in production).");
  if (env("RAZORPAY_API_BASE") || env("ANTHROPIC_API_BASE") || env("GOOGLE_API_BASE")) warnings.push("RAZORPAY_API_BASE / ANTHROPIC_API_BASE / GOOGLE_API_BASE are test settings (ignored in production); remove them.");

  const features = {
    payments: Boolean(env("RAZORPAY_KEY_ID") && env("RAZORPAY_KEY_SECRET")),
    googleSignIn: Boolean(env("GOOGLE_CLIENT_ID") && env("GOOGLE_CLIENT_SECRET")),
    errorAlerts: Boolean(env("ALERT_EMAIL")),
    paymentWebhook: Boolean(env("RAZORPAY_WEBHOOK_SECRET")),
    email: Boolean(env("RESEND_API_KEY") && (env("OTP_EMAIL_FROM") || env("RESEND_FROM"))),
    sms: Boolean((env("MSG91_AUTH_KEY") && env("MSG91_OTP_TEMPLATE_ID")) || (env("TWILIO_ACCOUNT_SID") && env("TWILIO_AUTH_TOKEN") && env("TWILIO_FROM"))),
    assistant: Boolean(env("ANTHROPIC_API_KEY")),
    speechToText: speechProvider() !== null,
    cron: Boolean(env("CRON_SECRET")),
  };
  const cod = paysCash();
  if (!features.payments && !paysUpi()) warnings.push(`Razorpay and UPI payments are off (RAZORPAY_KEY_ID + RAZORPAY_KEY_SECRET not set, UPI_PAYMENTS=off): ${cod ? "checkout takes cash on delivery only" : "checkout can't take any order (CASH_ON_DELIVERY is off too)"}.`);
  if (Boolean(env("GOOGLE_CLIENT_ID")) !== Boolean(env("GOOGLE_CLIENT_SECRET"))) warnings.push("Only one of GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET is set: \"Continue with Google\" stays hidden until both are.");
  else if (features.googleSignIn && !env("NEXT_PUBLIC_SITE_URL")) warnings.push("Google sign-in is on but NEXT_PUBLIC_SITE_URL isn't set: Google will refuse the website's return address. Set it and rebuild.");
  // Session cookies are Secure in production, and browsers drop those on a plain-http address.
  if (env("NEXT_PUBLIC_SITE_URL").startsWith("http://")) warnings.push("NEXT_PUBLIC_SITE_URL is http: nobody can stay signed in (customers, sellers, riders or admin) until the site is on https.");
  if (features.payments && !features.paymentWebhook) warnings.push("Razorpay keys set but RAZORPAY_WEBHOOK_SECRET isn't: payments from a closed tab are only found by the unpaid-order check.");
  if (features.payments && env("RAZORPAY_KEY_ID").startsWith("rzp_test_")) warnings.push("Razorpay is in TEST mode (rzp_test_ key): no real money is taken.");
  if (!features.email) warnings.push("Email is off (RESEND_API_KEY + sender): no sign-in codes or order emails. Customers sign in with a password meanwhile.");
  else if (!env("ORDERS_EMAIL_FROM")) warnings.push("ORDERS_EMAIL_FROM is not set: order confirmation emails will fall back to OTP_EMAIL_FROM.");
  if (!features.sms) warnings.push("SMS is off (MSG91 or Twilio): mobile sign-in codes and delivery alerts can't be sent, and riders can't sign in.");
  else if (env("MSG91_AUTH_KEY")) {
    const missingTemplates = [
      "MSG91_OTP_TEMPLATE_ID",
      "MSG91_TEMPLATE_ORDER_CONFIRMED",
      "MSG91_TEMPLATE_RIDER_OFFER",
      "MSG91_TEMPLATE_RIDER_ARRIVING",
      "MSG91_TEMPLATE_RIDER_ARRIVED",
      "MSG91_TEMPLATE_STORE_RECEIPT",
    ].filter((k) => !env(k));
    if (missingTemplates.length > 0) {
      warnings.push(`MSG91 templates pending DLT approval: ${missingTemplates.join(", ")} (SMS for those events will be skipped until set).`);
    }
  }
  const speech = speechConfigWarning();
  if (speech) warnings.push(speech);
  const missingInvoice = ["INVOICE_LEGAL_NAME", "INVOICE_GSTIN", "INVOICE_ADDRESS"].filter((k) => !env(k));
  if (missingInvoice.length) warnings.push(`${missingInvoice.join(", ")} not set: Riderzpro counts as not registered for GST. Customers get an order receipt instead of a tax invoice, and nothing on the site mentions GST.`);
  else if (gstinProblem(env("INVOICE_GSTIN").toUpperCase())) warnings.push(`INVOICE_GSTIN looks wrong, so Riderzpro counts as not registered for GST: ${gstinProblem(env("INVOICE_GSTIN").toUpperCase())}`);
  if (!env("ALERT_EMAIL")) warnings.push("ALERT_EMAIL not set: nobody is emailed about server errors or new orders.");
  if (!env("GRIEVANCE_OFFICER_NAME")) warnings.push("GRIEVANCE_OFFICER_NAME not set: the Privacy and Terms pages name no Grievance Officer. Set it and rebuild before opening to customers.");
  if (!features.cron) warnings.push("CRON_SECRET not set: schedule /api/cron/housekeeping hourly (see docs/DEPLOY.md); until then it only runs when the site is busy.");
  return { problems, warnings, features };
}
