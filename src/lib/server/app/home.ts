import "server-only";

import { gstRegistered } from "@/lib/invoice/supplier";
import type { AppConfig, HomeSection, Offer } from "@contract";
import type { AppHomeSectionId } from "@/lib/app-home";
import { ADDRESS_MAX } from "@/lib/account/types";
import { suggestionsFor } from "@/lib/catalog/car-search";
import { itemFits, sortItems } from "@/lib/catalog/filters";
import { couponOffer } from "@/lib/coupons/types";
import { coversOnSale, homeSlides } from "@/lib/data/home-slides";
import { SITE } from "@/lib/data/site";
import { findModelBySlug } from "@/lib/data/vehicles";
import { paysUpi } from "@/lib/payments/ways";
import { codEnabled, codMaxTotal } from "@/lib/server/cod";
import { publicCoupons } from "@/lib/server/coupons";
import { googleClientId } from "@/lib/server/google-auth";
import { CART_MAX_LINES } from "@/lib/server/customer-cart";
import { otpDeliveryAvailable, passwordSignUpOpen } from "@/lib/server/otp";
import { onlinePaymentsEnabled } from "@/lib/server/payments";
import { appHomeSetting, deliveryRule } from "@/lib/server/site-settings";
import { DISPATCH_HOURS } from "@/lib/store/shipping";
import { INDIAN_STATES } from "@/lib/vendor/validators";
import { allItems, categoriesOf, toCard } from "./catalog";
import { APP_IMAGE_WIDTHS, mediaImage } from "./image";

const RAIL = 12;

export async function offers(): Promise<Offer[]> {
  return (await publicCoupons()).map((c) => ({ code: c.code, title: c.title, text: c.description ?? couponOffer(c), minOrder: c.minOrder, endsAt: c.endsAt }));
}

/** The home screen: the sections switched on in Admin → App home, in that order. Empty ones are left out. */
export async function homeSections(car: string | null): Promise<HomeSection[]> {
  const [{ sections }, { items, snap }, coupons] = await Promise.all([appHomeSetting(), allItems(), offers()]);
  const cards = (list: typeof items) => list.slice(0, RAIL).map((i) => toCard(i, car, snap));
  const popular = sortItems(items, "popular");

  // They have a row of their own, unless the owner switched it off.
  const covers = new Set(sections.some((s) => s.id === "covers" && s.on) ? coversOnSale(items).map((i) => i.id) : []);

  const build: Record<AppHomeSectionId, () => HomeSection | null> = {
    banners: () => ({
      type: "banners",
      title: "",
      banners: homeSlides().map((s) => ({
        title: s.title,
        text: s.copy,
        button: s.cta,
        image: mediaImage(s.image),
        link: { to: "category", category: s.department, ...(s.group ? { group: s.group } : {}) },
      })),
    }),
    covers: () => {
      const products = cards(coversOnSale(items));
      return products.length ? { type: "products", id: "covers", title: "Car & bike covers", products, more: { to: "category", category: "covers-guards", group: "exterior" } } : null;
    },
    categories: () => {
      const categories = categoriesOf(items);
      return categories.length ? { type: "categories", title: "Shop by category", categories } : null;
    },
    fits: () => {
      const model = car ? findModelBySlug(car) : undefined;
      if (!car || !model) return null;
      // Made for this car first: universal parts fit everything and would fill the row.
      const own = popular.filter((i) => itemFits(i, car) && !i.fitment.includes("universal"));
      const products = cards(own.length ? own : popular.filter((i) => itemFits(i, car)));
      return products.length ? { type: "products", id: "fits", title: `For your ${model.name}`, products, more: null } : null;
    },
    ready: () => {
      const products = cards(popular.filter((i) => i.buyable && !covers.has(i.id)));
      return products.length ? { type: "products", id: "ready", title: "Ready to order", products, more: null } : null;
    },
    offers: () => (coupons.length ? { type: "offers", title: "Offers", offers: coupons } : null),
    sellers: () => {
      const products = cards(items.filter((i) => i.seller));
      return products.length ? { type: "products", id: "sellers", title: "From our sellers", products, more: null } : null;
    },
  };
  return sections.filter((s) => s.on).flatMap((s) => build[s.id]() ?? []);
}

/** The oldest app version still allowed: APP_MIN_VERSION, for when an old one must stop working. */
function minVersion(): string {
  const v = (process.env.APP_MIN_VERSION ?? "").trim();
  return /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v) ? v : "0.0.0";
}

export async function appConfig(): Promise<AppConfig> {
  const [{ notice }, { items }, rule] = await Promise.all([appHomeSetting(), allItems(), deliveryRule()]);
  return {
    minVersion: minVersion(),
    notice,
    payments: { online: onlinePaymentsEnabled(), cod: codEnabled(), codMax: codMaxTotal(), upi: paysUpi() },
    // 1 stands for "every order": the app draws progress towards this amount, and can't divide by 0.
    delivery: { fee: rule.fee, freeOver: Math.max(1, rule.freeOver), dispatchHours: DISPATCH_HOURS },
    limits: { qtyPerLine: 99, cartLines: CART_MAX_LINES, addresses: ADDRESS_MAX },
    signIn: {
      codes: { mobile: otpDeliveryAvailable("mobile"), email: otpDeliveryAvailable("email") },
      passwordSignUp: { mobile: passwordSignUpOpen("mobile"), email: passwordSignUpOpen("email") },
      google: googleClientId(),
    },
    imageWidths: [...APP_IMAGE_WIDTHS],
    searchSuggestions: suggestionsFor(items),
    states: [...INDIAN_STATES],
    gst: gstRegistered(),
    support: { phone: SITE.phone, email: SITE.email },
  };
}
