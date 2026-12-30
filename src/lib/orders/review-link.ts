import { SITE } from "@/lib/data/site";

/** Opens WhatsApp with a message to the customer asking for a review; the team member presses send. Client-safe. */
export function askReviewOnWhatsApp(o: { number: string; name: string; phone: string }): string {
  const first = o.name.trim().split(/\s+/)[0] || "";
  const text = `Hi${first ? ` ${first}` : ""}, thank you for shopping with Riderzpro. How was your order ${o.number}? Good or bad, please tell us here: ${SITE.url}/account/orders/${o.number}#review`;
  return `https://wa.me/91${o.phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(text)}`;
}
