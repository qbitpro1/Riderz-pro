import { INSTALL_WHERE } from "@/lib/store/install";
import { STUDIO_SERVICES_LIVE } from "@/lib/data/studio";
import { SITE } from "@/lib/data/site";
import { cashLimit, paysCash, paysOnline, paysUpi } from "@/lib/payments/ways";
import { UPI_HOLD_HOURS, UPI_PAYEE } from "@/lib/payments/upi";
import { gstRegistered, invoiceSupplier } from "@/lib/invoice/supplier";
import { DELIVERY_SENTENCE } from "@/lib/store/shipping";

export type PolicySection = {
  /** Anchor id — FAQ answers deep-link to `/{route}#{id}`. Keep stable. */
  id: string;
  heading: string;
  body: string[];
};

export type Policy = {
  slug: string;
  title: string;
  eyebrow: string;
  intro: string;
  /** Short search/share description; falls back to `intro` when absent. */
  metaDescription?: string;
  sections: PolicySection[];
};


/** Nothing here speaks of GST until Riderzpro is registered for it (supplier.ts). */
const GST = gstRegistered();
const PRICES = GST ? "Prices shown online include GST unless stated otherwise." : "The price shown is the price you pay, with nothing extra at checkout except delivery, and installation if you choose it.";

/** The pages explain only the ways to pay the checkout offers today. */
const ONLINE = paysOnline();
const CASH = paysCash();
const UPI = paysUpi();

const env = (k: string) => (process.env[k] ?? "").trim();

/**
 * Who runs the website, as the Consumer Protection (E-Commerce) Rules, 2020 ask us to show. Read from
 * the same server settings as the invoice (INVOICE_LEGAL_NAME, INVOICE_GSTIN, INVOICE_ADDRESS) and
 * GRIEVANCE_OFFICER_NAME / _EMAIL / _PHONE, at build time, so the pages change with a rebuild and no
 * code change. Lines whose setting is empty are left out rather than filled with a guess.
 *
 * The owner wants the company behind the GSTIN on tax invoices only, so these pages name it only with
 * SHOW_COMPANY_ON_SITE=true. The rules above ask for the legal name: see docs/DEPLOY.md.
 */
export function businessDetails() {
  const show = env("SHOW_COMPANY_ON_SITE") === "true";
  return {
    legalName: (show && env("INVOICE_LEGAL_NAME")) || SITE.legalName,
    gstin: (show && invoiceSupplier()?.gstin) || "",
    address: show ? env("INVOICE_ADDRESS") : "",
    officer: {
      name: env("GRIEVANCE_OFFICER_NAME"),
      email: env("GRIEVANCE_OFFICER_EMAIL") || SITE.email,
      phone: env("GRIEVANCE_OFFICER_PHONE") || SITE.phone,
    },
  };
}

function companySection(): PolicySection {
  const b = businessDetails();
  return {
    id: "who-we-are",
    heading: "Who we are",
    body: [
      `This website is run by ${b.legalName}${b.gstin ? ` (GSTIN ${b.gstin})` : ""}.`,
      ...(b.address ? [`Registered office: ${b.address}.`] : []),
      `Customer care: ${SITE.phone} or ${SITE.email}.`,
    ],
  };
}

function grievanceSection(): PolicySection {
  const { officer } = businessDetails();
  return {
    id: "grievance-officer",
    heading: "Grievance Officer",
    body: [
      `${officer.name ? `${officer.name}, Grievance Officer` : "Our Grievance Officer"}, ${businessDetails().legalName}. Email ${officer.email}, phone ${officer.phone}.`,
      "We acknowledge every complaint within 48 hours and resolve it within one month of receiving it. Give your order number if the complaint is about an order.",
    ],
  };
}


export const SUPPORT_POLICIES: Policy[] = [
  {
    slug: "shipping",
    title: "SHIPPING & DELIVERY",
    eyebrow: "Customer support",
    intro:
      "We ship accessories across India. Large items — body kits, roof racks, exhausts — travel by surface freight and are quoted separately.",
    sections: [
      {
        id: "dispatch",
        heading: "Dispatch times",
        body: [
          "Every in-stock order is dispatched within 24 hours of being placed, whether it is a Riderzpro product or a seller's. My orders shows when it ships, with the courier and tracking number where there is one.",
          "Made-to-order items — seat covers, painted spoilers" + (STUDIO_SERVICES_LIVE ? ", custom audio enclosures" : "") + " — carry the lead time shown on the product page. They follow the made-to-order terms on the Returns page.",
        ],
      },
      {
        id: "delivery-times",
        heading: "Delivery estimates",
        body: [
          "Metro cities: 2–3 working days. Tier 2 and 3 cities: 3–6 working days. North-east, Jammu & Kashmir, Ladakh and island territories: 6–10 working days.",
          "Oversized freight (body kits, bull bars, roof racks, tyre sets) moves by surface transport and typically takes 5–9 working days.",
        ],
      },
      {
        id: "charges",
        heading: "Shipping charges",
        body: [
          DELIVERY_SENTENCE,
          "Oversized items are quoted per consignment based on weight and destination. You approve the figure before we bill it.",
        ],
      },
      {
        id: "tracking",
        heading: "Order tracking",
        body: [
          "Signed in, you can follow each order on the My orders page, including each seller's progress and the courier and tracking number where there is one.",
          "If a consignment stalls for more than 48 hours, we chase the carrier ourselves rather than asking you to.",
          "Not sure where your order is? Use the Track your order page and we will get back to you.",
        ],
      },
      {
        id: "damaged-or-missing",
        heading: "Damaged or missing items",
        body: [
          "Record a short video while opening any package that arrives visibly damaged. Send it to us on the day of delivery and we ship a replacement immediately — no investigation, no arguing with the courier on your time.",
          "If something is missing from your parcel, send us a message the same day from the Contact page with your order number and a photo of what arrived, and we will confirm the next step with you.",
        ],
      },
    ],
  },
  {
    slug: "returns",
    title: "RETURNS, REFUNDS & CANCELLATIONS",
    eyebrow: "Customer support",
    intro:
      "If something doesn't fit, doesn't work or isn't what you expected, we take it back. Someone at Riderzpro stands behind every part we sell.",
    sections: [
      {
        id: "return-window",
        heading: "Return window",
        body: [
          "Same day only: ask for a return on the day your order is delivered. This applies to every return, including wrong, defective or non-fitting items, so please open and check your parcel as soon as it arrives.",
          "Items must be unused and in their original packaging, with all fittings and documentation included.",
          "A fault that shows up later is handled under the product's warranty, where it has one.",
        ],
      },
      {
        id: "fitment-guarantee",
        heading: "Fitment guarantee",
        body: [
          "If a part we confirmed as compatible does not fit your vehicle, tell us on the day of delivery: we collect it at our cost and refund you in full — including any installation labour you paid us.",
          "This is why we ask for your variant and year. Give us the wrong details and we can only offer a standard return.",
        ],
      },
      {
        id: "made-to-order",
        heading: "Made-to-order items",
        body: [
          "Made-to-order items — custom-cut seat covers (including Autoform sets), " + (STUDIO_SERVICES_LIVE ? "painted panels, custom audio enclosures, bespoke interiors" : "painted spoilers") + " — cannot be returned unless they are defective or do not fit as specified.",
          "Made-to-order items can be cancelled until production starts — usually within 24 hours of ordering.",
        ],
      },
      {
        id: "start-a-return",
        heading: "How to start a return",
        body: [
          "On the day of delivery, send us a message from the Contact page with your order number and a photo, or call us. We arrange reverse pickup in most pin codes within 72 hours.",
          "If you changed your mind, you pay the return courier. If the item is wrong, defective or doesn't fit as we confirmed, we pay it. There is no restocking fee.",
        ],
      },
      {
        id: "refunds",
        heading: "Refunds",
        body: [
          "Refunds are processed within 5 working days of the item reaching us, back to the original payment method.",
        ],
      },
      {
        id: "cancellations",
        heading: "Cancellations",
        body: [
          "Orders can be cancelled free of charge until they are dispatched. Send us a message from the Contact page with your order number.",
          "Made-to-order items can be cancelled until production starts — usually within 24 hours of ordering.",
        ],
      },
    ],
  },
  {
    slug: "warranty",
    title: "WARRANTY",
    eyebrow: "Customer support",
    intro:
      "Warranty is different for every product. Each product page shows its own warranty period.",
    sections: [
      {
        id: "product-warranties",
        heading: "Warranty by product",
        body: [
          "The warranty period is set for each product by its maker or seller, and it can be a few months, a year or longer. Where we have it, it is shown on the product page under Product details; if a product page shows no warranty, ask us before you buy and we will confirm it.",
          "The period shown when you ordered is the one that applies to your order.",
          "You can register a Riderzpro product at riderzpro.com/warranty, wherever you bought it. It isn't required; it puts your purchase on record, so a claim is quicker.",
        ],
      },
      {
        id: "workmanship",
        heading: "Fitting",
        body: [
          "Where we fit a product for you, the warranty on the fitting depends on the product and the work involved. It is confirmed when the installation is booked and confirmed to you in writing.",
          "If something we fitted rattles, leaks, fails or comes loose within that period, we fix it free.",
        ],
      },
      {
        id: "exclusions",
        heading: "What isn't covered",
        body: [
          "Damage from an accident, off-road impact beyond the product's rating, improper use, or work carried out on the part by someone else.",
          "Consumables: filters, pads, bulbs, wiper elements and tyres, which are covered by wear limits rather than time.",
        ],
      },
      {
        id: "claims",
        heading: "Making a warranty claim",
        body: [
          "Send us a message from the Contact page with your order number or registration number. We confirm how your claim will be handled; where a manufacturer replacement is required, we raise it and hand you the replacement — you never deal with the brand directly.",
        ],
      },
    ],
  },
  {
    slug: "installation",
    title: "INSTALLATION",
    eyebrow: "Customer support",
    intro:
      "Installation can be added to products that offer it. Workmanship is warranted by the team that did the work.",
    sections: [
      {
        id: "booking",
        heading: "Adding installation",
        body: [
          "Where a product offers installation, choose it on the product page: its price is shown there and on your order. We call you to agree the place and the time." + (STUDIO_SERVICES_LIVE ? " For anything else, ask on the Installation page and we tell you what is possible." : ""),
          "Autoform seat covers are made to order for your car: we take the order, confirm the pattern for your exact variant" + (STUDIO_SERVICES_LIVE ? ", and arrange the fitting with you." : " and have them made."),
        ],
      },
      {
        id: "where",
        heading: "Where we install",
        body: [INSTALL_WHERE],
      },
      {
        id: "reschedule",
        heading: "Rescheduling",
        body: ["Installation bookings can be rescheduled free of charge up to 24 hours before the slot."],
      },
      ...(!STUDIO_SERVICES_LIVE ? [] : [{
        id: "builds",
        heading: "Larger builds",
        body: [
          "Quotes, deposits and storage for larger builds are covered in the Installation bookings section of our Terms of Service.",
        ],
      }]),
      {
        id: "workmanship",
        heading: "Workmanship warranty",
        body: [
          "The warranty on fitting depends on the product and the work involved; it is confirmed when the installation is booked and confirmed to you in writing. The full terms are on the Warranty page.",
        ],
      },
    ],
  },
  {
    slug: "payments",
    title: "PAYMENTS",
    eyebrow: "Customer support",
    intro: GST ? "How you pay for an order, prices and GST, and refunds." : "How you pay for an order, prices, and refunds.",
    sections: [
      {
        id: "how-to-pay",
        heading: "How to pay",
        body: [
          ...(UPI
            ? [
                `Pay by UPI: sign in, place the order, and its page shows a QR code for the exact amount. Scan it with any UPI app, check that the name is ${UPI_PAYEE}, pay, and send us the screenshot on the same page. The UPI transaction ID is optional and helps us find your payment faster.`,
                `We confirm the order once we have seen the money in our account. Until you send a screenshot we hold your items for ${UPI_HOLD_HOURS} hours; after that the order is cancelled. If you paid and the order was cancelled, open it in My orders and send the screenshot: we return the money or help you order again.`,
                `We never ask for your UPI PIN, a card number or a one-time code, and never by phone. You don't need a PIN to receive a refund.`,
              ]
            : []),
          ...(ONLINE
            ? [
                "Pay online at checkout: complete the payment securely with Razorpay by UPI, card, netbanking or wallet. Your order is confirmed as soon as the payment goes through. Its bill is in My orders once it is delivered.",
                "If an online payment isn't completed within 30 minutes, the order is cancelled and nothing is charged. If money left your account anyway, it is refunded.",
              ]
            : []),
          ...(CASH
            ? [
                `Cash on delivery: signed in, on orders up to ${cashLimit()}, you can choose to pay in cash or by UPI when the order arrives. We may call to confirm a cash on delivery order before it ships. A refund on a cash on delivery order is paid to your bank account or UPI.`,
              ]
            : []),
          ...(ONLINE || CASH || UPI ? [] : ["Ordering on the website is paused. Send us a message and we will help you."]),
        ],
      },
      {
        id: "prices",
        heading: GST ? "Prices and GST" : "Prices",
        body: [
          `${PRICES} Shipping is added as described on the Shipping page.`,
        ],
      },
      {
        id: "refund-method",
        heading: "Refunds",
        body: [
          "Refunds go back to the original payment method (for UPI, the account you paid from; for cash on delivery, your bank account or UPI) within 5 working days of the item reaching us. For online payments, your bank may take a few more working days to show the refund.",
        ],
      },
    ],
  },
];

export const LEGAL_POLICIES: Policy[] = [
  {
    slug: "privacy",
    title: "PRIVACY POLICY",
    eyebrow: "Legal",
    metaDescription: "What personal information Riderzpro collects, why we collect it, and how to access, correct or delete it.",
    intro: "This policy explains what Riderzpro collects when you use this website or the Riderzpro app, why, and what you can ask us to do about it.",
    sections: [
      {
        id: "on-this-site",
        heading: "What this website stores on your device",
        body: [
          "Your cart, your saved car, your theme choice, your recently viewed products and a copy of your wishlist are kept in your browser's local storage on your own device.",
          "When you sign in, a sign-in cookie keeps you signed in (60 days for shoppers). Sellers, delivery riders and our team have their own sign-in cookies. These cookies are needed for the site to work; we set no advertising or tracking cookies.",
          "We count how many people visit and which pages they open, on our own server and without cookies. The count does not say who you are, cannot be linked to your account and is deleted after 90 days.",
        ],
      },
      {
        id: "in-the-app",
        heading: "The Riderzpro app",
        body: [
          "The app keeps your cart, your car, your saved and recently viewed products and your recent searches on your phone. Your sign-in is kept in the phone's protected storage.",
          "It asks for your location only when you tap \"Use my current location\", to fill in an address, and for notifications only so we can tell you about your orders. If you allow notifications, we keep your phone's notification address until you sign out, and Expo, Google and Apple deliver the messages. They contain your order number and what happened, not your name or address.",
          "If the app crashes it sends us a technical report, and it counts how often things are done, such as how many times products are opened. Neither says who you are. The app has no advertising and does not track you.",
        ],
      },
      {
        id: "what-we-collect",
        heading: "What we collect from you",
        body: [
          "Your account: your name, mobile number and/or email address, your password if you set one (stored only as a one-way hash), your saved delivery addresses, wishlist and car.",
          "If you choose \"Continue with Google\", Google gives us the name and email address of the Google account you pick, and we use them to open or find your Riderzpro account. We never see your Google password, and we don't keep your Google photo or look at anything else in your Google account.",
          "Your orders: the items, the delivery details you give at checkout (name, phone, email, address and, if you choose \"Detect my location\", your location at that moment) and the order history, so we can deliver, honour warranties and answer questions. Messages you send us from the help form are kept with them.",
          ...(UPI ? ["If you pay by UPI, we keep the payment screenshot you send us, the transaction ID if you give it, the amount and whether we accepted it. Our team and, once we accept it, the sellers of your order can see the screenshot. It may show your name, UPI ID and bank, so cover anything you don't want us to see except the amount, date, status and transaction ID."] : []),
          ...(ONLINE ? ["Online payments are taken by Razorpay on its own secure page. We never see or store your card, UPI or bank details; we keep the payment reference, amount and status."] : []),
          "If you order on a seller's shop screen in their store, we keep your name and mobile number with that order.",
          "Products you register: your name, mobile number, the product, your car or bike model, and where and when you bought it. If you leave the box for offers ticked, we also keep what you agreed to and when.",
          "Enquiries that reach us through the website, by phone or by email, with the vehicle details we need to confirm fitment (make, model, variant and year).",
        ],
      },
      {
        id: "riders-sellers",
        heading: "Sellers and delivery riders",
        body: [
          "Sellers give us business and tax details, bank details and documents to verify their store. Bank account numbers and PAN are stored encrypted and shown only to our finance team when needed.",
          "Delivery riders give us their name, mobile, city and vehicle details. While a rider is delivering an order, and only if they agree, their phone shares its location so the customer can follow the delivery. The route trail is deleted when the delivery ends; the last point of a delivered order is kept for 30 days in case of a dispute, then deleted.",
        ],
      },
      {
        id: "ai-assistant",
        heading: "The AI shopping assistant",
        body: [
          "If you use the AI assistant (on this website or on a seller's shop screen), what you type or say is sent to Anthropic, which provides the AI model, to produce the answer. Don't type personal details into it; it never asks for them. We don't use your questions for advertising.",
        ],
      },
      {
        id: "why",
        heading: "Why we collect it",
        body: [
          "To run your account, fulfil orders, confirm fitment, take payments and refunds, schedule installation bookings, honour warranties and answer your messages.",
          "To keep the site secure: sign-in codes, limits on repeated attempts and a record of account and order changes.",
          "To contact you about an order or enquiry you started. We do not add you to marketing lists without your consent.",
          `To send you offers on WhatsApp, if the box for offers was ticked when you registered a product. You can untick it, and registering doesn't depend on it. To stop, reply STOP to an offer, or call ${SITE.phone} or write to ${SITE.email}.`,
        ],
      },
      {
        id: "sharing",
        heading: "Who we share it with",
        body: [
          "The seller of any marketplace item you order (your name, phone and delivery address, to fulfil it), our delivery riders and logistics partners, for delivery.",
          `Service providers who process it for us: ${ONLINE ? "Razorpay (payments), " : ""}our email and SMS providers (sign-in codes, order confirmations and delivery alerts), Anthropic (the AI assistant) and OpenStreetMap services (maps, routes and turning a location into an address).`,
          "WhatsApp (Meta) and the service we send through, only if you agreed to offers on WhatsApp: they get your mobile number and the message.",
          "Google, only if you choose \"Continue with Google\": Google learns that you signed in to Riderzpro, under its own privacy policy. We don't tell Google what you look at or buy.",
          "Google Translate, only if you choose a language other than English: the text of the pages you view, including your own account and order pages, is sent to Google to be translated, under Google's privacy policy. Switch back to English to stop it.",
          "We never sell personal data, and we do not share your vehicle details with third-party marketers.",
        ],
      },
      {
        id: "retention",
        heading: "How long we keep it",
        body: [
          "Sign-in codes: one day. Sign-in sessions: until they expire or you sign out. Rider location: as described above.",
          "Registered products: four years from the purchase, or until you ask us to delete them. Deleting your account doesn't remove them, as you can register without one.",
          "Orders, invoices and payment records: as long as tax and accounting law requires.",
          "Your account until you delete it. You can delete it yourself under My account → Settings; order records we must keep by law are kept without your account.",
        ],
      },
      {
        id: "your-rights",
        heading: "Your rights and grievances",
        body: [
          "You can ask us for a copy of what we hold, ask us to correct it, or ask us to delete it, subject to our legal obligation to retain transaction records.",
          `Write to ${SITE.email} and we respond within 30 days.`,
        ],
      },
      grievanceSection(),
      companySection(),
    ],
  },
  {
    slug: "delete-account",
    title: "DELETE YOUR ACCOUNT",
    eyebrow: "Legal",
    metaDescription: "How to delete your Riderzpro account and what is removed, in the app, on the website or by email.",
    intro: "You can delete your Riderzpro account and its data at any time. You don't need the app for it, and it costs nothing.",
    sections: [
      {
        id: "how",
        heading: "How to delete it",
        body: [
          "In the Riderzpro app: Account, then your name, then \"Delete my account\".",
          "On this website: sign in, open My account → Settings, and choose to delete the account.",
          `Can't sign in? Write to ${SITE.email} from the email on your account, or tell us its mobile number, with the subject "Delete my account". We check that the account is yours and delete it within 30 days.`,
        ],
      },
      {
        id: "what-goes",
        heading: "What is deleted",
        body: ["Your name, mobile number, email and password, your saved addresses, car, cart and wishlist, your sign-ins on every device, and your phone's notification address. This happens at once and can't be undone."],
      },
      {
        id: "what-stays",
        heading: "What we have to keep",
        body: ["Records of orders, invoices and payments, for as long as tax and accounting law requires. They are no longer linked to an account."],
      },
    ],
  },
  {
    slug: "terms",
    title: "TERMS OF SERVICE",
    eyebrow: "Legal",
    metaDescription: "The terms for buying from Riderzpro: online orders and installation bookings.",
    intro: "These terms govern purchases from this website and installation bookings with Riderzpro.",
    sections: [
      {
        id: "orders-and-prices",
        heading: "Orders, prices and estimates",
        body: [
          `${PRICES} ${ONLINE ? "Orders paid online at checkout go through Razorpay and are confirmed once the payment goes through; an order not paid within 30 minutes is cancelled. " : ""}${UPI ? `Orders paid by UPI are confirmed once we have seen the payment in our account; one without a payment screenshot after ${UPI_HOLD_HOURS} hours is cancelled. ` : ""}${CASH ? "Cash on delivery orders are confirmed by us before they ship. " : ""}${STUDIO_SERVICES_LIVE ? "Build configurator totals are estimates: they become binding only in a written quote issued after a fitment check." : ""}`.trim(),
          "We honour a written quote for 15 days. Where a part price moves because of an import duty or exchange rate change, we tell you before proceeding and you may cancel free of charge.",
        ],
      },
      {
        id: "delivery-returns",
        heading: "Delivery, returns, cancellations and warranty",
        body: [
          "Delivery, returns and refunds, cancellations and warranty are set out on the Shipping, Returns and Warranty pages, which form part of these terms.",
        ],
      },
      {
        id: "installation-bookings",
        heading: "Installation bookings",
        body: [
          "Installation bookings can be rescheduled free of charge up to 24 hours before the slot. Anything else about the booking is confirmed with you when we call to set it up.",
        ],
      },
      ...(!STUDIO_SERVICES_LIVE ? [] : [{
        id: "modifications-and-the-law",
        heading: "Modifications and the law",
        body: [
          "All work is carried out in line with the Central Motor Vehicles Rules. We do not remove emissions equipment, and we will not carry out modifications that cannot be made road-legal.",
          "Where a modification requires RTO endorsement, insurer notification or re-certification, we tell you in writing before starting. Compliance with those requirements remains the owner's responsibility.",
        ],
      }]),
      {
        id: "liability",
        heading: "Liability",
        body: [
          "Our liability for any claim is limited to the amount you paid for the product or service in question. Nothing in these terms limits liability that cannot be limited under Indian law.",
        ],
      },
      {
        id: "governing-law",
        heading: "Governing law",
        body: [
          "These terms are governed by the laws of India. Disputes are subject to the exclusive jurisdiction of the courts of Bengaluru, Karnataka.",
        ],
      },
      grievanceSection(),
      companySection(),
    ],
  },
];

export function findPolicy(list: Policy[], slug: string): Policy | undefined {
  return list.find((p) => p.slug === slug);
}
