import { LIVE_BRANDS } from "@/lib/catalog/brands";
import { INSTALL_WHERE } from "@/lib/store/install";
import { STUDIO_SERVICES_LIVE } from "@/lib/data/studio";
import { gstRegistered } from "@/lib/invoice/supplier";
import { cashLimit, paysCash, paysOnline, paysUpi } from "@/lib/payments/ways";
import { DELIVERY_SENTENCE } from "@/lib/store/shipping";


/** Only the ways to pay the checkout offers today. */
const online = paysOnline();
const cash = paysCash() ? `cash on delivery (signed in, on orders up to ${cashLimit()})` : null;
const upi = paysUpi() ? "pay by UPI (signed in: scan our QR code and send the payment screenshot)" : null;
const PAY = [upi, online ? "pay online with Razorpay (UPI, cards, netbanking or wallets)" : null, cash ? `choose ${cash}` : null].filter(Boolean).join(", or ") || "send us a message: ordering on the website is paused";

export type FaqItem = {
  q: string;
  a: string;
  /** Policy section the answer is based on, e.g. `/support/returns#fitment-guarantee`. */
  href: string;
  hrefLabel: string;
};

export type FaqGroup = {
  id: string;
  title: string;
  items: FaqItem[];
};

/** One source of truth for the /faq page and its FAQPage JSON-LD. */
export const FAQ_GROUPS: FaqGroup[] = [
  {
    id: "ordering",
    title: "Ordering",
    items: [
      {
        q: "How do I place an order?",
        a: `Add products to your cart, fill in your delivery details, then ${PAY}. ${online ? "An online order is confirmed as soon as the payment goes through. " : ""}${upi ? "A UPI order is confirmed once we have checked your payment. " : ""}Signed in, you see every order and its progress in My orders.`,
        href: "/support/payments#how-to-pay",
        hrefLabel: "How to pay",
      },
      {
        q: "Which brands do you sell?",
        a: `${LIVE_BRANDS.map((b) => b.name).join(", ").replace(/, ([^,]*)$/, " and $1")}, and products from approved sellers. For example, Accufit floor mats, boot mats and mud flaps are listed by car model, with the price on each page.`,
        href: "/brands",
        hrefLabel: "All brands",
      },
      {
        q: "Can I cancel an order?",
        a: "Yes, free of charge until it is dispatched. Made-to-order items can be cancelled until production starts, usually within 24 hours of ordering. Send us a message from the Contact page with your order number.",
        href: "/support/returns#cancellations",
        hrefLabel: "Cancellations",
      },
      {
        q: "What does made to order mean?",
        a: `Items such as Autoform seat covers${STUDIO_SERVICES_LIVE ? ", painted panels and custom audio enclosures" : " and spoilers painted in your colour"} are made for your car. They carry the lead time shown on the product page, and cannot be returned unless defective or not fitting as specified.`,
        href: "/support/returns#made-to-order",
        hrefLabel: "Made-to-order items",
      },
    ],
  },
  {
    id: "fitment",
    title: "Fitment",
    items: [
      {
        q: "How do I know a part will fit my car?",
        a: "Save your car on the site and the shop shows what is listed for it. Where a product page says fitment is confirmed before dispatch, we check it with you first. If you are not sure, send us your car, variant and year before you order.",
        href: "/support/returns#fitment-guarantee",
        hrefLabel: "Fitment guarantee",
      },
      {
        q: "What if a part you confirmed doesn't fit?",
        a: "We collect it at our cost and refund you in full, including any installation labour you paid us. This applies when the variant and year you gave us were correct.",
        href: "/support/returns#fitment-guarantee",
        hrefLabel: "Fitment guarantee",
      },
    ],
  },
  {
    id: "delivery",
    title: "Delivery",
    items: [
      {
        q: "How much is shipping?",
        a: `${DELIVERY_SENTENCE} Oversized items such as body kits and roof racks are quoted per consignment and you approve the figure before we bill it.`,
        href: "/support/shipping#charges",
        hrefLabel: "Shipping charges",
      },
      {
        q: "How long does delivery take?",
        a: "Every in-stock order is dispatched within 24 hours. Delivery is 2–3 working days to metro cities, 3–6 to tier 2 and 3 cities and 6–10 to the north-east, Jammu & Kashmir, Ladakh and island territories. Oversized freight typically takes 5–9 working days.",
        href: "/support/shipping#delivery-times",
        hrefLabel: "Delivery estimates",
      },
      {
        q: "How do I track my order?",
        a: "Sign in and open My orders to see each seller's progress and the courier tracking number. If you cannot find an update, use the Track your order page and we will get back to you.",
        href: "/track-order",
        hrefLabel: "Track your order",
      },
      {
        q: "My parcel arrived damaged. What now?",
        a: "Record a short video while opening it and send it to us on the day of delivery. We ship a replacement immediately.",
        href: "/support/shipping#damaged-or-missing",
        hrefLabel: "Damaged or missing items",
      },
    ],
  },
  {
    id: "returns",
    title: "Returns",
    items: [
      {
        q: "What is your return policy?",
        a: "Same day only: ask for a return on the day your order is delivered. Items must be unused and in their original packaging, with all fittings and documentation included. Made-to-order items cannot be returned unless defective or not fitting as specified.",
        href: "/support/returns#return-window",
        hrefLabel: "Return window",
      },
      {
        q: "How do I start a return, and when do I get my refund?",
        a: "On the day of delivery, send us a message from the Contact page with your order number and a photo, or call us. We arrange reverse pickup in most pin codes within 72 hours. You pay the return courier if you changed your mind; we pay it if the item is wrong, defective or doesn't fit as we confirmed. We refund to the original payment method within 5 working days of the item reaching us.",
        href: "/support/returns#start-a-return",
        hrefLabel: "How to start a return",
      },
      {
        q: "What does the warranty cover?",
        a: "Warranty is different for every product: each product page shows its own period. The warranty on any fitting we do depends on the product and is confirmed to you in writing.",
        href: "/support/warranty#product-warranties",
        hrefLabel: "Product warranties",
      },
    ],
  },
  {
    id: "installation",
    title: "Installation",
    items: [
      {
        q: "Can you fit what I buy?",
        a: "Where a product offers installation, you can add it on the product page, at the price shown there." + (STUDIO_SERVICES_LIVE ? " For anything else, ask us." : ""),
        href: "/support/installation#booking",
        hrefLabel: "Installation",
      },
      {
        q: "Where do you install?",
        a: INSTALL_WHERE,
        href: "/support/installation#where",
        hrefLabel: "Where we install",
      },
      {
        q: "Can I reschedule a booking?",
        a: "Yes, free of charge up to 24 hours before the slot.",
        href: "/support/installation#reschedule",
        hrefLabel: "Rescheduling",
      },
    ],
  },
  {
    id: "oe",
    title: "OE parts",
    items: [
      {
        q: "Do you sell Original Equipment (OE) parts?",
        a: "Where a seller lists an OE part, the shop's filters have \"Original Equipment (OE) only\". If you can't find the one you need, ask us and we'll tell you whether we can get it.",
        href: "/contact",
        hrefLabel: "Contact us",
      },
    ],
  },
  {
    id: "payments",
    title: "Payments",
    items: [
      {
        q: "How do I pay?",
        a: `At checkout, ${PAY}. ${online ? "An online order not paid within 30 minutes is cancelled and nothing is charged. " : ""}Refunds go back the way you paid; for cash on delivery, to your bank account or UPI.`,
        href: "/support/payments#how-to-pay",
        hrefLabel: "How to pay",
      },
      {
        q: gstRegistered() ? "Do prices include GST?" : "Are there extra charges at checkout?",
        a: gstRegistered() ? "Prices shown online include GST unless stated otherwise. Shipping is added as described under Shipping charges." : "Only delivery, and installation if you choose it. Shipping is added as described under Shipping charges.",
        href: "/support/payments#prices",
        hrefLabel: gstRegistered() ? "Prices and GST" : "Prices",
      },
    ],
  },
];

export function faqJsonLd(groups: typeof FAQ_GROUPS) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: groups.flatMap((g) => g.items).map((i) => ({
      "@type": "Question",
      name: i.q,
      acceptedAnswer: { "@type": "Answer", text: i.a },
    })),
  };
}
