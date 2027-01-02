import { absUrl } from "./seo";
import { SITE } from "./site";
import { MEDIA } from "@/lib/media";
import { bySize, leadSlug, modelTitle, sameCar } from "@/lib/catalog/family";
import { slugify } from "@/lib/catalog/listing-import";
import { productHref, type ProductDetail, type ProductImage } from "@/lib/store/types";

/**
 * STRUCTURED DATA AND TITLES OF OUR OWN PRODUCT PAGES
 *
 * What Google reads for price, stock and colours. Checked against its documentation for merchant listings and
 * product variants (December 2026): a Product needs a name, a picture and an offer (or a rating), or it is reported
 * as an error. So a product that can't be ordered carries none of it, rather than a price nobody can pay.
 */

export const imageUrl = (image: ProductImage): string => {
  const src = image.kind === "media" ? MEDIA[image.key].src : image.src;
  return src.startsWith("http") ? src : absUrl(src.startsWith("/") ? src : `/${src}`);
};

const AVAILABILITY: Record<ProductDetail["availability"], string> = {
  "in-stock": "InStock",
  "made-to-order": "BackOrder",
  "out-of-stock": "OutOfStock",
  "coming-soon": "PreOrder",
};

/** Has a price that can be paid (perhaps when it is back in stock). */
export const sellable = (d: ProductDetail): boolean => d.price !== null && d.indexable && d.availability !== "coming-soon";

/**
 * The Offer for a buyable product. A from-priced product (options raise the price) is an
 * AggregateOffer spanning the cheapest to the dearest combination of its available choices.
 */
function offersLd(detail: ProductDetail) {
  const base = {
    priceCurrency: "INR",
    availability: `https://schema.org/${AVAILABILITY[detail.availability]}`,
    itemCondition: "https://schema.org/NewCondition",
    seller: { "@type": "Organization", name: SITE.name },
    url: absUrl(productHref(detail.slug)),
    // Cut or painted for one car: the shop's return window (seo.ts) doesn't apply (/support/returns#made-to-order).
    ...(detail.availability === "made-to-order"
      ? { hasMerchantReturnPolicy: { "@type": "MerchantReturnPolicy", applicableCountry: "IN", returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted" } }
      : {}),
  };
  const price = detail.price ?? 0;
  if (!detail.priceFrom || detail.options.length === 0) return { "@type": "Offer", price, ...base };

  let low = price;
  let high = price;
  let count = 1;
  for (const o of detail.options) {
    const deltas = o.values.filter((v) => v.available).map((v) => v.priceDelta);
    if (deltas.length === 0) return { "@type": "Offer", price, ...base };
    low += Math.min(...deltas);
    high += Math.max(...deltas);
    count *= deltas.length;
  }
  return { "@type": "AggregateOffer", lowPrice: low, highPrice: high, offerCount: count, ...base };
}

/** The product, inside its group of colours when it has any. Null when there is nothing valid to say. */
export function productLd(d: ProductDetail, members: ProductDetail[]): object | null {
  const rated = d.rating !== null && Boolean(d.reviews);
  if (!sellable(d) && !rated) return null;
  const colours = d.variant?.colour ? sameCar(members, d).filter((m) => m.indexable) : [];
  const groupId = colours.length > 1 ? slugify(`${d.variant!.family} ${d.variant!.car ?? ""}`) : null;
  const product = {
    "@type": "Product",
    name: d.title,
    brand: { "@type": "Brand", name: d.brandName },
    description: d.summary ?? productDescription(d),
    ...(d.code ? { sku: d.code } : {}),
    ...(d.variant?.colour ? { color: d.variant.colour } : {}),
    ...(groupId ? { inProductGroupWithID: groupId } : {}),
    ...(d.images.length ? { image: d.images.map(imageUrl) } : {}),
    ...(sellable(d) ? { offers: offersLd(d) } : {}),
    // Only approved customer reviews (src/lib/server/reviews.ts) make a rating.
    ...(rated ? { aggregateRating: { "@type": "AggregateRating", ratingValue: d.rating, reviewCount: d.reviews } } : {}),
  };
  if (!groupId) return { "@context": "https://schema.org", ...product };
  return {
    "@context": "https://schema.org",
    "@type": "ProductGroup",
    name: modelTitle(d.variant!),
    description: product.description,
    brand: product.brand,
    productGroupID: groupId,
    variesBy: ["https://schema.org/color"],
    // Every colour has a page of its own: this one in full, the others by address.
    hasVariant: [product, ...colours.filter((m) => m.slug !== d.slug).map((m) => ({ url: absUrl(productHref(m.slug)) }))],
  };
}

/** What a product is, for names that don't say it ("Autoform SPIKE", "Blaupunkt THA 485"). */
const KIND: Record<string, { word: string; said: RegExp }> = {
  "interior/seat-covers": { word: "Car Seat Cover", said: /\bseat\b/i },
  "interior/floor-mats": { word: "Car Floor Mats", said: /\bfloor\b|\bcar mat/i },
  "interior/steering-covers": { word: "Steering Cover", said: /steering/i },
  "interior/tissue-boxes": { word: "Car Tissue Box", said: /\bbox\b/i },
  "multimedia/amplifiers": { word: "Car Amplifier", said: /amplifier/i },
  "multimedia/displays": { word: "Car Stereo", said: /stereo|head unit|\bscreen\b|tablet/i },
};

export function fullName(d: ProductDetail): string {
  const kind = KIND[`${d.department}/${d.group}`];
  // Its names leave the brand out, and "Qubo dash cam" is what people search for.
  if (d.brand === "qubo" && !/qubo/i.test(d.title)) return `Qubo ${d.title}`;
  return !kind || kind.said.test(d.title) ? d.title : `${d.title.replace(/(\d)\s?inch\b/gi, "$1 inch")} ${kind.word}`;
}

/** For search results, where the product has no description of its own: only what its record says. */
export function productDescription(d: ProductDetail): string {
  const facts = [
    ...d.options.map((o) => `${o.name}: ${list(o.values.filter((v) => v.available).map((v) => v.label))}`),
    ...d.highlights,
  ].filter((f) => f.length < 60 && !/www\.|^R-\d|^IS \d|warranty/i.test(f));
  const start = `${fullName(d)}${d.code && !d.title.toLowerCase().includes(d.code.toLowerCase()) ? `, model ${d.code}` : ""}.`;
  const end = `Price, details and delivery at Riderzpro${d.installation ? ", with installation" : ""}.`;
  let middle = "";
  for (const f of facts) if (start.length + middle.length + f.length + end.length < 156) middle += ` ${f}.`;
  return `${start}${middle} ${end}`;
}

const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

/** Title and description of a cover's lead page, which stands for the model in every colour. Null for any other page. */
export function modelMeta(d: ProductDetail, members: ProductDetail[]): { title: string; description: string } | null {
  if (!d.variant?.car || !d.variant.colour || leadSlug(members, d) !== d.slug) return null;
  const colours = sameCar(members, d).filter((m) => m.indexable);
  if (colours.length < 2) return null;
  const name = modelTitle(d.variant).replace(/^Riderzpro\s+/i, "");
  const traits = d.highlights.map((h) => h.split(":")[0]).filter((h) => !/two covers in one/i.test(h)).slice(0, 2);
  return {
    title: bySize(d.variant.familyName) ? `${name}: ${list(colours.map((m) => m.variant!.colour!))}` : `${name}: ${colours.length} Colours`,
    description: `${name} in ${list(colours.map((m) => (bySize(d.variant!.familyName) ? m.variant!.colour! : m.variant!.colour!.toLowerCase())))}.${traits.length ? ` ${traits.join(". ")}.` : ""} See prices and stock for your ${bySize(d.variant.familyName) ? "size" : "model"}.`,
  };
}
