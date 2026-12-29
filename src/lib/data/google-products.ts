import { createHash } from "node:crypto";
import { sameCar } from "@/lib/catalog/family";
import { slugify } from "@/lib/catalog/listing-import";
import { productHref, type ProductDetail } from "@/lib/store/types";
import { fullName, imageUrl, productDescription, sellable } from "./product-ld";
import { absUrl } from "./seo";
import { SITE } from "./site";
import { DEPARTMENT_BY_SLUG } from "./taxonomy";

/**
 * THE PRODUCT FILE FOR GOOGLE MERCHANT CENTER (/google-products.xml)
 *
 * Google fetches it once a day and lists what is in it, free, with photo and price. Price and stock have to be
 * those of the product page, or Google refuses the product. Only Riderzpro's own products: the Merchant Center
 * account is in Riderzpro's name, so sellers' listings stay out.
 */

const xml = (s: string) =>
  // Characters XML doesn't allow at all would make Google refuse the whole file.
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Google allows 50 characters, and an ID must never change: it carries the product's history. */
export const googleId = (slug: string): string => (slug.length <= 50 ? slug : `${slug.slice(0, 41)}-${createHash("sha256").update(slug).digest("hex").slice(0, 8)}`);

/** Real photos of the product. Stock photography (kind "media") isn't the product, and Google wants no drawings. */
const photos = (d: ProductDetail): string[] => d.images.filter((i) => i.kind === "remote" && !/\.svg($|\?)/i.test(i.src)).map(imageUrl);

/**
 * What can be listed. Made-to-order products stay out: Google wants a fixed date for them, which nobody can
 * promise, and they have return rules of their own.
 */
export const listable = (d: ProductDetail): boolean => sellable(d) && d.price! > 0 && d.availability !== "made-to-order" && photos(d).length > 0;

const isCover = (d: ProductDetail): boolean => /-(car-body|bike)-cover$/.test(d.variant?.family ?? "");

function item(d: ProductDetail, family: ProductDetail[]): string {
  const [main, ...more] = photos(d);
  const colours = d.variant?.colour ? sameCar(family, d).filter(listable) : [];
  const own = d.brand === "riderzpro";
  const fields: [string, string | null | undefined][] = [
    ["id", googleId(d.slug)],
    ["title", fullName(d).slice(0, 150)],
    ["description", (d.summary ?? productDescription(d)).slice(0, 5000)],
    ["link", absUrl(productHref(d.slug))],
    ["image_link", main],
    ...more.slice(0, 10).map((src): [string, string] => ["additional_image_link", src]),
    ["availability", d.availability === "in-stock" ? "in_stock" : "out_of_stock"],
    ["price", `${d.price} INR`],
    ["condition", "new"],
    ["brand", d.brandName],
    // The maker's model number identifies other brands' products. Ours have no barcode or maker's number.
    ["mpn", own ? null : d.code],
    ["identifier_exists", own || !d.code ? "no" : null],
    ["product_type", `${DEPARTMENT_BY_SLUG[d.department].name} > ${isCover(d) ? (/bike/.test(d.variant!.family) ? "Bike Covers" : "Car Covers") : d.groupName}`],
    ["color", d.variant?.colour?.slice(0, 40)],
    ["item_group_id", colours.length > 1 ? googleId(slugify(`${d.variant!.family} ${d.variant!.car ?? ""}`)) : null],
    ["custom_label_0", isCover(d) ? "body-cover" : null],
  ];
  return `    <item>\n${fields.filter(([, v]) => v).map(([k, v]) => `      <g:${k}>${xml(v!)}</g:${k}>`).join("\n")}\n    </item>`;
}

/** The whole file, body covers first. */
export function googleProductsXml(all: ProductDetail[], families: ReadonlyMap<string, ProductDetail[]>): { body: string; count: number } {
  const listed = all.filter(listable).sort((a, b) => Number(isCover(b)) - Number(isCover(a)));
  const items = listed.map((d) => item(d, d.variant ? (families.get(d.variant.family) ?? []) : []));
  return {
    count: items.length,
    body: `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${xml(SITE.name)}</title>
    <link>${absUrl("/")}</link>
    <description>Products of ${xml(SITE.name)}</description>
${items.join("\n")}
  </channel>
</rss>
`,
  };
}
