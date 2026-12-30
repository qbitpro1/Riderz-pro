import { STUDIO_SERVICES_LIVE } from "@/lib/data/studio";
import "server-only";

import { findArticle } from "@/lib/blog";
import { vehicleWord } from "@/lib/catalog/family";
import { isCarCover } from "@/lib/catalog/on-sale";
import type { ShopItem } from "@/lib/catalog/types";
import type { AssistantLink, AssistantMessage } from "@/lib/assistant/types";
import { couponOffer } from "@/lib/coupons/types";
import { SITE } from "@/lib/data/site";
import { cashLimit, paysCash, paysUpi } from "@/lib/payments/ways";
import { shownDelivery } from "@/lib/server/site-settings";
import { ACROSS_INDIA, INSTALL_WHERE } from "@/lib/store/install";
import { DISPATCH_PROMISE, deliverySentence } from "@/lib/store/shipping";
import { productHref } from "@/lib/store/types";
import { catalogSnapshot, getCatalog } from "../catalog";
import { publicCoupons } from "../coupons";
import { liveVendorItems } from "../marketplace";
import { describeFound, findProducts, naming, readAsk, wordsFor, type Bike, type WebTopic } from "./find";
import { inr, noLatin } from "./local";
import { modelLabel } from "./search";

/**
 * THE WEBSITE'S ASK AI, on the free engine (find.ts, no AI service): Riderzpro's own catalogue and approved
 * sellers' live products, public fields only. Fixed answers for returns, delivery and the like come
 * from the support pages (src/lib/data/policies.ts) so the two never disagree.
 */

const SHOW = 6;

/** The bikes and scooters with covers of their own (Riderzpro's families), for "activa cover". */
async function bikesWithCovers(): Promise<Bike[]> {
  const bikes = new Map<string, Bike>();
  for (const members of (await catalogSnapshot()).families.values()) {
    for (const m of members) {
      const v = m.variant;
      if (!v?.car || !m.indexable || !isCarCover(m) || vehicleWord(v.familyName) !== "bike") continue;
      const buyable = m.price !== null && m.availability !== "coming-soon" && m.availability !== "out-of-stock";
      const bike = bikes.get(v.car) ?? { name: v.car, covers: [] };
      bike.covers.push({ familyName: v.familyName, colour: v.colour ?? null, member: { slug: m.slug, href: productHref(m.slug), price: m.price, mrp: m.mrp, image: { kind: "none" }, buyable, availability: m.availability } });
      bikes.set(v.car, bike);
    }
  }
  return [...bikes.values()];
}

const HELP = "Tell me your car or bike and what you're after, for example “car cover for Creta”, “Activa cover” or “floor mats under 8000”.";

/** What the checkout really offers today. Exported for its test. */
export function paymentReply(online: boolean): string {
  const ways = [paysUpi() ? "by UPI (sign in, scan our QR code and send the payment screenshot; we confirm the order after checking it)" : null, online ? "online with UPI, card, net banking or wallet" : null, paysCash() ? `in cash or by UPI on delivery (sign in first; orders up to ${cashLimit()})` : null].filter(Boolean);
  return ways.length ? `At checkout you can pay ${ways.join(", or ")}.` : `Ordering on the website is paused right now. Call us on ${SITE.phone} and we'll help you.`;
}

async function topicReply(topic: WebTopic, onlinePay: boolean): Promise<string | null> {
  switch (topic) {
    case "greeting":
      return `Hi! I can find accessories for your car or bike. ${HELP}`;
    case "thanks":
      return "You're welcome. Ask me anything else for your car or bike.";
    case "returns":
      return "You can return unused items in their original packaging if you ask on the day of delivery. You pay the return courier if you changed your mind; we pay it if the item is wrong, defective or doesn't fit as we confirmed. Made-to-order items (custom seat covers, painted parts) can only be returned if they're defective or don't fit as specified. If a part we confirmed for your car doesn't fit, tell us the same day: we collect it and refund you in full. Refunds reach you within 5 working days of the item getting back to us. Details: Returns page under Support.";
    case "delivery":
      return `${ACROSS_INDIA} ${deliverySentence(await shownDelivery())} ${DISPATCH_PROMISE.replace("Dispatched", "In-stock orders are dispatched")}. Metro cities take 2–3 working days, other cities 3–6. Made-to-order items show their lead time on the product page.`;
    case "cancel":
      return "Yes, you can cancel free of charge until the order is dispatched. Send us a message from the Contact page with your order number, or call us on " + SITE.phone + ". Made-to-order items can be cancelled until production starts, usually within 24 hours of ordering.";
    case "bill":
      return "Your bill is in My orders once your order is delivered, ready to print or save.";
    case "installation":
      return `Installation can be added to products marked with the wrench: choose it on the product page, where its price is shown. ${INSTALL_WHERE}` + (STUDIO_SERVICES_LIVE ? " For anything else, ask us on the Contact page." : " We don't do other workshop work, such as body kits, paint protection film or tuning.");
    case "payment":
      return paymentReply(onlinePay);
    case "order_status":
      return "To see your order, sign in under Account → My orders. If you ordered without signing in, send us your order number on the Track your order page and we get back to you.";
    case "warranty":
      return "Warranty is different for every product: where we have it, the product page shows it. Tell me a product and I'll find it.";
    case "contact":
      return `You can call us on ${SITE.phone} or email ${SITE.email}. The Contact page has every way to reach us.`;
    case "bargain":
      return "Online prices are fixed, but coupon codes often take more off Riderzpro's own products. Ask me “any offers?” to see the codes running now.";
    case "offers": {
      const codes = (await publicCoupons()).slice(0, 4);
      if (!codes.length) return "There are no coupon codes running right now. Ask me for “biggest discount” to see the products with the biggest saving.";
      return `Codes running now: ${codes.map((c) => `${c.code} (${couponOffer(c)}${c.minOrder ? `, orders over ${inr(c.minOrder)}` : ""})`).join("; ")}. They apply to Riderzpro's own products at checkout. See all on the Offers page.`;
    }
    default:
      return null;
  }
}

export type WebAnswer = { text: string; products: ShopItem[]; link: AssistantLink | null };
const say = (text: string): WebAnswer => ({ text, products: [], link: null });

export async function askWebLocal(history: AssistantMessage[], garageSlug: string | null, onlinePay: boolean): Promise<WebAnswer> {
  const last = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
  if (noLatin(last)) return say("Sorry, I can read English or Hinglish typed in English letters for now, like “creta ke liye seat cover”.");

  const [house, sellers, bikes] = await Promise.all([getCatalog(), liveVendorItems(), bikesWithCovers()]);
  const all: ShopItem[] = [...house, ...sellers];
  const shop = wordsFor(all, bikes);
  const garageName = garageSlug ? modelLabel(garageSlug) : null;
  const ask = readAsk(history, garageSlug && garageName ? { slug: garageSlug, name: garageName } : null, shop, bikes);

  // Warranty, offers and hello are answered only when no product was named; the rest always.
  if (ask.topic) {
    const always = !["warranty", "offers", "bargain", "greeting", "thanks"].includes(ask.topic);
    const fixed = always || (ask.words.length === 0 && ask.vehicle === null) ? await topicReply(ask.topic, onlinePay) : null;
    if (fixed) return say(fixed);
  }

  const article = ask.guide ? findArticle(ask.guide) : undefined;
  const link = article ? { href: `/blog/${article.slug}`, label: article.title } : null;
  if (ask.words.length === 0 && ask.vehicle === null && ask.sort === "relevance" && ask.min === null && ask.max === null) {
    return { ...say(link ? "This guide answers it:" : `I didn't catch which product you need. ${HELP}`), link };
  }

  const shown = history.flatMap((m) => (m.role === "assistant" ? (m.products ?? []) : []));
  const lastShown = [...history].reverse().find((m) => m.role === "assistant")?.products ?? [];
  const found = findProducts(all, ask, shop, ask.more ? shown : lastShown, SHOW);
  if (!found.items.length) {
    const what = naming(ask.words, ask.vehicle, shop.kind);
    return {
      ...say(
        ask.more ? "That's everything I have for this. Try another product, or a different budget."
          : ask.cheaper ? "These are already the lowest-priced ones I have for this."
            : `I couldn't find ${what}${ask.car ? ` for the ${ask.car.name}` : ""} in our shop right now. Try car covers, bike covers, floor mats, seat covers, speakers or lights, or browse the Shop.`,
      ),
      link,
    };
  }
  return { text: `${describeFound(ask, found, shop)}${link ? " This guide helps you choose:" : ""}`, products: found.items, link };
}
