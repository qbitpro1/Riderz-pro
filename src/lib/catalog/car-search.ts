import { ALL_MODELS } from "@/lib/data/vehicles";
import { DEPARTMENT_BY_SLUG } from "@/lib/data/taxonomy";
import { norm } from "@/lib/search/match";
import { itemFits } from "./filters";
import type { ShopItem } from "./types";

/**
 * The buyer app's product search. It reads a car's name as a car: "swift car cover" is covers that fit a
 * Swift, whether or not the product's own words mention one, and "thar accessories" is everything for a
 * Thar. The other words must each be in the title, code, brand, category or keywords.
 */

/** Words that say nothing about the product. They only count when there is nothing else to go by. */
const FILLER = new Set(["car", "cars", "for", "my", "the", "a", "an", "of", "in", "with", "and", "accessories", "accessory", "parts", "buy", "online", "best"]);

const MODELS = ALL_MODELS.map((m) => ({ slug: m.slug, name: norm(m.name), make: norm(m.brand).split(" ") })).sort((a, b) => b.name.length - a.name.length);

/** The car a search names ("thar roxx" before "thar"), and the words left without it and its make. */
export function readSearch(q: string): { car: string | null; carName: string; words: string[] } {
  const text = ` ${norm(q.slice(0, 80))} `;
  const model = MODELS.find((m) => text.includes(` ${m.name} `));
  const words = (model ? text.replace(` ${model.name} `, " ") : text).split(" ").filter((w) => w && !model?.make.includes(w));
  return { car: model?.slug ?? null, carName: model?.name ?? "", words };
}

/** What was asked for, best match first: what can be bought, then made for that car, then named in the title. */
export function searchItems<T extends ShopItem>(items: T[], q: string): { items: T[]; car: string | null } {
  const { car, carName, words } = readSearch(q);
  const telling = words.filter((w) => !FILLER.has(w));
  if (!car && !words.length) return { items, car };
  const needed = telling.length || car ? telling : words;

  const hits: { item: T; score: number }[] = [];
  for (const item of items) {
    const title = norm(item.title);
    const all = `${title} ${norm(`${item.code ?? ""} ${item.brandName} ${item.sub} ${DEPARTMENT_BY_SLUG[item.category]?.name ?? ""} ${item.keywords}`)}`;
    const named = car !== null && ` ${all} `.includes(` ${carName} `);
    if (car && !named && !itemFits(item, car)) continue;
    if (!needed.every((w) => all.includes(w))) continue;
    let score = item.buyable ? 1000 : 0;
    if (car && item.fitment.includes(car)) score += 20;
    else if (car && !itemFits(item, car)) score -= 20; // names the car, but its maker doesn't list it
    for (const w of words) score += title.startsWith(w) ? 3 : title.includes(w) ? 2 : all.includes(w) ? 1 : 0;
    hits.push({ item, score });
  }
  return { items: hits.sort((a, b) => b.score - a.score).map((h) => h.item), car };
}
