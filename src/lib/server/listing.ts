import "server-only";

import type { CategorySlug } from "@/lib/data/products";
import { getCategory } from "@/lib/data/products";
import { getCategory as recoilCategory, productsInCategory } from "@/lib/data/recoil";
import { COLLECTION_BY_SLUG } from "@/lib/data/collections";
import { findShelf, onShelf } from "@/lib/data/shelves";
import { findModelBySlug } from "@/lib/data/vehicles";
import { getBrand } from "@/lib/catalog";
import type { ShopItem } from "@/lib/catalog/types";
import { itemsBySlug } from "@/components/shop/catalogLookup";
import { catalogFor, getCatalog, itemsForModel } from "./catalog";
import { liveVendorItems, publicStore } from "./marketplace";

/**
 * What the menus may show: each department's groups that hold something, sellers' products included, and
 * "oe" where a department has Original Equipment parts.
 */
export async function menuGroups(): Promise<Record<string, string[]>> {
  const groups: Record<string, Set<string>> = {};
  for (const i of [...(await getCatalog()), ...(await liveVendorItems())]) {
    const g = (groups[i.category] ??= new Set());
    g.add(i.group);
    if (i.oe) g.add("oe");
  }
  return Object.fromEntries(Object.entries(groups).map(([d, g]) => [d, [...g]]));
}

/**
 * The products of one listing page, by name: "shop", "department:interior", "shelf:interior/floor-mats", "brand:recoil",
 * "collection:…", "car:thar", "recoil:amplifiers", "store:…". The page and /api/catalog/list both
 * read them here, so the rest of a list always belongs to its first page. Null for an unknown name.
 */
export async function listingItems(list: string): Promise<ShopItem[] | null> {
  const [kind, slug = ""] = list.split(":");
  switch (kind) {
    case "shop":
      // Approved sellers' live products follow the house range; empty when there is no database.
      return [...(await getCatalog()), ...(await liveVendorItems())];
    case "department": {
      if (!getCategory(slug)) return null;
      const department = slug as CategorySlug;
      return [...(await getCatalog()).filter((i) => i.category === department), ...(await liveVendorItems({ department }))];
    }
    case "shelf": {
      const shelf = findShelf(slug.split("/")[0], slug.split("/")[1] ?? "");
      return shelf ? [...(await getCatalog()), ...(await liveVendorItems({ department: shelf.department }))].filter((i) => onShelf(shelf, i)) : null;
    }
    case "brand": {
      const brand = getBrand(slug);
      return brand ? catalogFor(brand.slug) : null;
    }
    case "collection": {
      const c = Object.hasOwn(COLLECTION_BY_SLUG, slug) ? COLLECTION_BY_SLUG[slug] : undefined;
      return c ? (await getCatalog()).filter(c.match) : null;
    }
    case "car":
      return findModelBySlug(slug) ? itemsForModel(slug) : null;
    case "recoil":
      return recoilCategory(slug) ? itemsBySlug(productsInCategory(slug as Parameters<typeof productsInCategory>[0]).map((p) => p.slug)) : null;
    case "store": {
      const store = await publicStore(slug);
      return store ? (store.house ? getCatalog() : liveVendorItems({ vendorId: store.id })) : null;
    }
    default:
      return null;
  }
}
