import "server-only";

import type { AssistantMessage } from "@/lib/assistant/types";
import { docOf, searchItems } from "@/lib/catalog/car-search";
import { forCar, vehicleWord } from "@/lib/catalog/family";
import { isCarCover } from "@/lib/catalog/on-sale";
import type { FamilyMember, ShopItem } from "@/lib/catalog/types";
import { findModelBySlug } from "@/lib/data/vehicles";
import { clean, isOfKind, readSearch, shopWords, type ShopWords } from "@/lib/search/engine";
import { budgetWords, FILLER, findBudget, findCar, findSort, findTopic, inr, prep, TOPIC_WORDS, type Sort, type Topic } from "./local";

/**
 * ASK AI'S PRODUCT SEARCH on the website: a shopper's sentence → the products it asks for. No AI service.
 *
 * It takes the sentence apart (typing mistakes, car or bike, budget, order, product words), searches with the
 * shop's own engine (src/lib/search/engine.ts) and, when no product answers every word, leaves out the words
 * that name no product. It says only what the product list says: advice comes as a link to a guide.
 * Pure: the caller hands it the products (web-local.ts).
 */

/** A bike or scooter with covers of its own: its cover in each colour (null: a family without colours). */
export type Bike = { name: string; covers: { familyName: string; colour: string | null; member: FamilyMember }[] };

export type Guide = { slug: string; title: string };

export type Ask = {
  topic: WebTopic | null;
  /** The sentence with typing mistakes put right, when there were any. */
  corrected: string | null;
  car: { slug: string; name: string } | null;
  bike: Bike | null;
  vehicle: "car" | "bike" | null;
  /** Product words, in the shopper's order. */
  words: string[];
  min: number | null;
  max: number | null;
  sort: Sort;
  more: boolean;
  cheaper: boolean;
  guide: string | null;
  /** The whole sentence, spelling put right. */
  said: string;
  /** Other bikes the name could mean: "activa" is also the Activa 125. */
  otherBikes: string[];
};
export type WebTopic = Topic | "cancel" | "bill";

/* ------------------------------------------------------------- words */

const COLOURS = new Set("black white silver grey gray red blue green beige brown tan camo jungle golden gold maroon orange yellow".split(" "));

/** Ordinary words shoppers use that no product carries: right as they are, never "corrected" into a product. */
const PLAIN = new Set(
  (
    "rain rains rainy raining water monsoon summer winter heat heats heated heating sunlight sunny dirt dirty dusty mitti dhool dhoop baarish barish garmi thand paani pani " +
    "scratch scratches scratching paint colour color colours outside outdoor outdoors open parking park parked terrace garage home house road office street under tree bird birds " +
    "wash washing washed clean cleaning cleaner remove damage damaged damages protect protects protection protected safe safety strong stronger strongest durable quality thick thin soft hard heavy light lightweight " +
    "daily long short small large medium size sizes sized inch year years month months week weeks today tomorrow kids family pets dog travel trip highway city night dark raat " +
    "smell smells smelling badbu stink pain back kamar dard comfort comfortable noise noisy vibration loud louder sound puncture punctured flat charge charging phone mobile " +
    "horn wiper wipers helmet helmets battery polish shampoo gloves jacket oil engine door doors roof window windows glass mirror mirrors front rear side left right boot dashboard driver " +
    "have having give given make made makes like love looking bought using used useful user think know please help helps need needs needed should shall would could might must will been being were was when where while with without into onto from they them then than that this these those there here very much many more most some same such only also even ever every each both just really actually maybe " +
    "your yours mine bhai bhaiya sir madam dear friend wife husband father papa mummy gift birthday diwali buying purchase available availability come comes came coming going want wants wanted keep keeps kept stay stays turn turns gets getting feel feels start stop work works working " +
    "real original genuine duplicate brand brands branded company website online number time timing timings open closed address location located"
  ).split(" "),
);

/** Filler for a search in sentences, on top of the shop screen's (local.ts). */
const SAYS_NOTHING = new Set(
  (
    "my me the a for is of show will would should shall may might must been being were was am an and or if but because then than there here they them he she his her as be so too into onto out off not dont don't doesnt won't cant " +
    "have having make makes like love bought use using used useful think know help helps needed wants keep stays stay gets getting feel feels start work works working bhai bhaiya sir madam dear available availability come comes coming going " +
    "under open outside outdoor outdoors parking parked park daily every day days real original genuine brand brands company website online number quality durable strong good size sizes model wise year years month months purchase buying mine yours paas mein main mai se hu hoon ho raha rahi rahe liya lene wale nhi nahi na toh to " +
    "vehicle vehicles car cars bike bikes scooter scooty scooters motorcycle motorbike wheeler auto two " +
    "gst invoice cancel cancelled cancellation gets hot very much many tell explain mean means vs versus or between which better worth"
  ).split(" "),
);
/** Say too little on their own: a "puncture kit" is not any kit. */
const TOO_WIDE = new Set("kit kits set sets tool tools box boxes pack accessory accessories wire wires cable cables number car bike".split(" "));
const saysNothing = (w: string) => FILLER.has(w) || TOPIC_WORDS.has(w) || SAYS_NOTHING.has(w);

const BIKE = /\b(bikes?|scooters?|scooty|scooties|two ?wheelers?|motorcycles?|motorbikes?)\b/;
const CAR = /\b(cars?|gaadi|gadi|gaddi|suv|sedan|hatchback)\b/;

/* --------------------------------------------- a need, not a product */

/** "My car gets hot", "bad smell": the products for it. Used only when the sentence names no product. */
const NEEDS: [RegExp, string][] = [
  [/\b(hot|heat|heats|heating|garmi|summer)\b/, "sunshade"],
  [/\b(rain|rains|rainy|monsoon|water|waterproof|baarish|barish|dust|dusty|dhool|mitti|sun|sunlight|dhoop|bird|birds|tree|terrace)\b/, "cover"],
  [/\b(smell|smells|smelling|badbu|stink|odour|odor)\b/, "freshener"],
  [/\b(back ?pain|pain|kamar|dard|back)\b/, "back rest"],
  [/\b(neck)\b/, "neck rest"],
  [/\b(puncture|punctured|flat|air|hawa)\b/, "tyre inflator"],
  [/\b(night|dark|raat|visibility|fog)\b/, "headlight"],
  [/\b(noise|noisy|vibration)\b/, "sound proofing"],
  [/\b(bass|loud|louder)\b/, "woofer"],
  [/\b(music|songs?|gaana|gaane|audio)\b/, "speaker"],
  [/\b(charge|charging)\b/, "charger"],
  [/\b(clean|cleaning|cleaner|wash|washing)\b/, "microfiber"],
];

/** Questions a guide on the blog answers. First match wins; the slugs are checked in find.test.ts. */
export const GUIDES: [RegExp, string][] = [
  [/\bscratch/, "does-car-cover-scratch-paint"],
  [/\b(3d|5d|7d|9d)\b.*\b(3d|5d|7d|9d)\b/, "3d-5d-7d-9d-car-mats-difference"],
  [/\b(clean|wash)\w*\b.*\bmats?\b|\bmats?\b.*\b(clean|wash)/, "how-to-clean-7d-car-mats"],
  [/\b(wash|clean|store|fold|put on)\w*\b.*\bcovers?\b|\bcovers?\b.*\b(wash|clean|store|fold)/, "how-to-use-and-wash-vehicle-cover"],
  [/\bairbags?\b/, "seat-covers-side-airbags"],
  [/\b(material|leatherette|nappa|fabric|towel)s?\b.*\bseat|\bseat covers?\b.*\b(material|best|better|which|leatherette|nappa|fabric|towel)s?\b|\b(best|which)\b.*\bseat covers?\b/, "car-seat-cover-materials"],
  [/\b(reversible|2 in 1)\b/, "2-in-1-bike-cover-vs-single-colour"],
  [/\bcomponent\b.*\bcoaxial\b|\bcoaxial\b.*\bcomponent\b/, "component-vs-coaxial-car-speakers"],
  [/\b(match|matching)\b.*\bamp/, "match-car-amplifier-to-speakers"],
];
const BIKE_SIZE = "bike-cover-size-guide";
const CAR_CHOICE = "how-to-choose-car-cover-india";
const CHOOSING = /\b(best|better|which|konsa|kaunsa|rain|rainy|monsoon|water|sun|sunlight|dust|heat|hot|garmi|baarish|barish|dhoop|dhool|outside|outdoor|terrace|colour|color)\b/;

function guideFor(t: string, vehicle: "car" | "bike" | null, words: string[]): string | null {
  const g = GUIDES.find(([re]) => re.test(t))?.[1] ?? null;
  if (g) return g;
  if (!isBody(words)) return null;
  if (vehicle === "bike") return /\b(size|sizes|fit|fits|which)\b/.test(t) ? BIKE_SIZE : null;
  return CHOOSING.test(t) ? CAR_CHOICE : null;
}

/* ------------------------------------------------------------ topics */

function topicOf(t: string): WebTopic | null {
  if (/\bcancel/.test(t)) return "cancel";
  if (/\b(invoice|gst|bill)\b/.test(t)) return "bill";
  if (/\b(address|location|located|timings?|open now|closed|customer care|helpline|call|phone number|contact|human|agent|staff|talk to|whatsapp)\b/.test(t)) return "contact";
  if (/\b(offers?|coupons?|promo|discounts?|sale)\b/.test(t) && !/\b(more|extra|better|some|give|do|dedo) discount\b/.test(t)) return "offers";
  if (/\b(return|returns|refund|exchange|wapas|vapas)\b/.test(t)) return "returns";
  if (/\b(cod|cash on delivery|upi|emi|net ?banking|payments?|pay|paying|credit card|debit card)\b/.test(t)) return "payment";
  if (/\b(install|installs|installation|installed|installing|lagwa|lagana|lagao|mechanic|workshop)\b/.test(t)) return "installation";
  const other = findTopic(t);
  // Said another way above, or not something the website does.
  return other === "contact" || other === "installation" || other === "payment" || other === "returns" || other === "checkout" ? null : other;
}

/* ------------------------------------------------------------ reading */

/** Words of a bike's name that don't tell which bike it is. */
const NOT_A_NAME = new Set("plus pro street cruise electric cng sport star city neo air max royal enfield davidson hero honda bajaj tvs suzuki yamaha ktm harley the".split(" "));

/** "activa", "classic 350", "splendor plus": the bike a sentence names, best match first, else in catalogue order. */
function findBike(tokens: string[], bikes: Bike[]): { bike: Bike; used: Set<string>; others: string[] } | null {
  const found = bikes.flatMap((bike) => {
    const hit = clean(bike.name).split(" ").filter((w) => tokens.includes(w));
    return hit.some((w) => w.length > 2 && !/^\d+$/.test(w) && !NOT_A_NAME.has(w)) ? [{ bike, hit }] : [];
  });
  const most = Math.max(...found.map((f) => f.hit.length));
  const [best, ...rest] = found.filter((f) => f.hit.length === most);
  return best ? { bike: best.bike, used: new Set(best.hit), others: rest.map((r) => r.bike.name) } : null;
}

function read(text: string, shop: ShopWords, bikes: Bike[]): Ask {
  const budget = findBudget(text);
  const plain = budget.spans.reduce((s, x) => s.replace(x, " "), prep(text));
  const typed = clean(plain).replace(/\bmatts?\b/g, "mat");
  const fixed = shop.fix(typed, (w) => PLAIN.has(w) || saysNothing(w));
  let tokens = fixed.split(" ").filter(Boolean);
  const car = findCar(tokens);
  tokens = tokens.filter((_, i) => !car?.used.has(i));
  const bike = car ? null : findBike(tokens, bikes);
  if (bike) tokens = tokens.filter((w) => !bike.used.has(w));
  const vehicle = bike || BIKE.test(fixed) ? "bike" : car || CAR.test(fixed) ? "car" : null;
  // "7D or 9D mats?": both kinds are the answer, not a mat that is both.
  const grades = tokens.filter((w) => /^\dd$/.test(w));
  if (grades.length > 1) tokens = tokens.filter((w) => !grades.includes(w));
  const words = tokens.filter((w) => !saysNothing(w) && (w.length > 1 || /\d/.test(w)) && !/^\d{4,}$/.test(w));
  return {
    topic: topicOf(fixed),
    corrected: fixed !== typed ? fixed : null,
    car: car ? { slug: car.slug, name: car.name } : null,
    bike: bike?.bike ?? null,
    vehicle,
    words,
    min: budget.min,
    max: budget.max,
    sort: findSort(fixed),
    more: /\b(more|others|other options|another|next|aur|baaki|baki)\b/.test(fixed),
    cheaper: /\b(cheaper|less expensive|sasta wala|saste wale|kam wala|lower price)\b/.test(fixed),
    guide: guideFor(fixed, vehicle, words),
    said: fixed,
    otherBikes: bike?.others ?? [],
  };
}

/** This question, with what the earlier ones already said: "in black", "cheaper ones", "for thar". */
export function readAsk(history: AssistantMessage[], garage: { slug: string; name: string } | null, shop: ShopWords, bikes: Bike[]): Ask {
  const asked = history.filter((m) => m.role === "user").map((m) => read(m.content, shop, bikes));
  const now = asked.at(-1)!;
  const before = asked.slice(0, -1).reverse();
  if (now.topic && !["offers", "bargain"].includes(now.topic)) return now;
  const kinds = (a: Ask) => (shop.phrase(a.words) ? a.words : a.words.filter((w) => shop.kind(w) && !TOO_WIDE.has(w)));
  if (now.vehicle === null) {
    const v = before.find((a) => a.vehicle !== null);
    const follows = before.length > 0 && (kinds(now).length === 0 || isBody(now.words));
    if (v && (v.vehicle === "car" || follows)) Object.assign(now, { car: v.car, bike: v.bike, vehicle: v.vehicle, otherBikes: v.otherBikes });
  }
  if (!now.car && now.vehicle !== "bike" && garage) Object.assign(now, { car: garage, vehicle: "car" });
  const need = kinds(now).length === 0 ? NEEDS.find(([re]) => re.test(now.said))?.[1] : undefined;
  if (need) now.words = need.split(" ");
  else if (kinds(now).length === 0) {
    const last = before.find((a) => kinds(a).length > 0);
    // Only a follow-up borrows the last product: a colour, a price, a car, "more". Not "helmet".
    if (last && now.words.every((w) => COLOURS.has(w))) {
      const newColour = now.words.some((w) => COLOURS.has(w));
      now.words = [...now.words, ...last.words.filter((w) => !newColour || !COLOURS.has(w))];
      if (now.min === null && now.max === null && !now.cheaper) Object.assign(now, { min: last.min, max: last.max });
      if (now.sort === "relevance") now.sort = last.sort;
    }
  }
  return now;
}

/* ----------------------------------------------------------- searching */

/** A cover for the whole car or bike, not for a seat or a steering wheel. */
function isBody(words: string[]): boolean {
  const w = words.map((x) => x.replace(/s$/, ""));
  return w.includes("cover") && !w.some((x) => ["seat", "steering", "wheel", "stepney", "mirror", "gear", "key"].includes(x));
}

const plural = (w: string) => (/(s|x|ing|gear|\d[a-z]?)$/i.test(w) ? w : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`);
const UPPER = new Set(["led", "drl", "7d", "9d", "5d", "3d", "tpe", "pu", "usb", "gps", "dsp"]);

/** "silver car covers", "7D mats": what was searched, as a shopper would write it. */
export function naming(words: string[], vehicle: "car" | "bike" | null, kind: (w: string) => boolean): string {
  if (words.length === 0) return vehicle === "bike" ? "bike covers" : "accessories";
  const single = words.map((w) => (kind(w) || COLOURS.has(w) ? w.replace(/([^s])s$/, "$1") : w));
  const colours = single.filter((w) => COLOURS.has(w));
  const others = single.filter((w) => !COLOURS.has(w));
  if (isBody(words) && vehicle && !others.some((w) => /^(car|bike|body)$/.test(w))) others.splice(others.indexOf("cover"), 0, vehicle);
  const all = [...colours, ...others].map((w) => (UPPER.has(w) ? w.toUpperCase() : w));
  if (others.length && kind(others.at(-1)!)) all.push(plural(all.pop()!));
  return all.join(" ");
}

export type FoundProducts = {
  items: ShopItem[];
  /** The words that found them: fewer than were asked when no product answers all. */
  used: string[];
  /** Words left out because no product answers them together with the rest. */
  dropped: string[];
  /** Nothing in the budget: these are the closest, lowest price first. */
  overBudget: boolean;
  /** Bikes: something other than a cover was asked for, and covers are all there is. */
  onlyCovers: boolean;
};

export function findProducts(all: ShopItem[], ask: Ask, shop: ShopWords, shownIds: string[], limit: number): FoundProducts {
  const none = { items: [], used: ask.words, dropped: [], overBudget: false, onlyCovers: false };
  const isBike = (i: ShopItem) => vehicleWord(`${i.title} ${i.sub}`) === "bike";
  const car = ask.car?.slug ?? null;

  let pool = all.filter((i) => i.buyable && i.price !== null);
  let words = ask.words;
  let onlyCovers = false;
  if (ask.vehicle === "bike") {
    pool = pool.filter(isBike);
    onlyCovers = (words.some(shop.kind) || shop.phrase(words)) && !isBody(words);
    if (onlyCovers || !words.some(shop.kind)) words = ["bike", "cover", ...words.filter((w) => COLOURS.has(w))];
    else if (isBody(words)) words = ["bike", ...words.filter((w) => w !== "bike")];
  } else if (ask.vehicle === "car") {
    pool = pool.filter((i) => !isBike(i));
    if (isBody(words) && !words.includes("body")) {
      words = [...words.filter((w) => !/^covers?$/.test(w)), "car", "cover"];
    }
  }
  // "Cover" alone is one for the whole car or bike, never a seat cover.
  if (words.some((w) => /^covers?$/.test(w))) {
    const body = isBody(words);
    pool = pool.filter((i) => isCarCover({ department: i.category, group: i.group, sub: i.sub, title: i.title }) === body);
  }
  if (car) {
    pool = pool.filter((i) => {
      if (i.fitment.length) return i.fitment.includes(car) || i.fitment.includes("universal");
      // The maker lists no cars: fine, unless its name says it is for another one.
      const named = readSearch(i.title).car;
      return !named || named === car;
    });
  }

  // All the words; else without those that name no product; else without any one of them.
  const kinds = words.filter((w) => shop.kind(w) || w === "car" || w === "bike");
  const tries = [words, words.filter((w) => kinds.includes(w) || COLOURS.has(w)), kinds, ...kinds.map((_, i) => kinds.filter((_, k) => k !== i))];
  let used = words;
  let hits: ShopItem[] = [];
  if (words.length === 0) hits = [...pool].sort((a, b) => made(b, car) - made(a, car));
  for (const t of words.length ? tries : []) {
    const q = t.join(" ");
    // Too little left to go by, or only everyday words no product is named after ("horn", in a tweeter's name).
    if (!q || t.every((w) => TOO_WIDE.has(w)) || (t.every((w) => PLAIN.has(w) && !shop.kind(w)) && !shop.phrase(t))) continue;
    // The search box corrects spelling too; here that is done, so a "correction" is a word no product has.
    const r = searchItems(pool, q);
    if (r.items.length === 0 || r.corrected) continue;
    // Left with "cover" from "spare wheel cover": that would be another thing.
    if (isBody(t) && !isBody(words)) continue;
    // Named so, not only mentioned in a description: "cooling seat" is no stereo with a cooling fan.
    const named = r.items.filter((i) => isOfKind(i, docOf, t.filter((w) => shop.kind(w))) || t.some((w) => shop.kind(w) && clean(`${i.title} ${i.sub}`).includes(w.replace(/s$/, ""))));
    if (named.length === 0 && t.some(shop.kind)) continue;
    hits = named.length ? named : r.items;
    used = t;
    break;
  }
  if (hits.length === 0) return { ...none, onlyCovers };

  // The thing itself, when there is any, not what only mentions it: "speakers" are not speaker wire.
  const kindOnly = used.filter((w) => shop.kind(w) || w === "car" || w === "bike");
  const same = kindOnly.length ? hits.filter((i) => isOfKind(i, docOf, kindOnly)) : [];
  const fitFirst = (l: ShopItem[]) => (car ? [...l].sort((a, b) => made(b, car) - made(a, car)) : l);
  hits = fitFirst(same.length ? same : hits).map((i) => forModel(i, ask));

  // Shown before: the ids are the cards', the same before and after a model is picked.
  const shown = hits.filter((i) => shownIds.includes(i.id));
  if (ask.more || ask.cheaper) hits = hits.filter((i) => !shownIds.includes(i.id));
  let max = ask.max;
  if (ask.cheaper && shown.length) max = Math.min(...shown.map((i) => i.price!)) - 1;
  const within = hits.filter((i) => (max === null || i.price! <= max) && (ask.min === null || i.price! >= ask.min));
  const overBudget = within.length === 0 && hits.length > 0 && !ask.cheaper;
  const by: Record<Sort, (a: ShopItem, b: ShopItem) => number> = {
    relevance: () => 0,
    price_asc: (a, b) => a.price! - b.price!,
    price_desc: (a, b) => b.price! - a.price!,
    discount: (a, b) => off(b) - off(a),
  };
  const items = (overBudget ? [...hits].sort(ask.min !== null && ask.max === null ? by.price_desc : by.price_asc) : [...within].sort(by[ask.cheaper ? "price_asc" : ask.sort])).slice(0, limit);
  return { items, used, dropped: ask.words.filter((w) => !used.includes(w) && !/^(covers?|bikes?|cars?)$/.test(w)), overBudget, onlyCovers };
}

const made = (i: ShopItem, car: string | null) => (car && i.fitment.includes(car) ? 2 : i.fitment.includes("universal") ? 1 : 0);
const off = (i: ShopItem) => (i.mrp && i.price && i.mrp > i.price ? (i.mrp - i.price) / i.mrp : 0);

/** The card of a cover sold by model, opening and pricing the shopper's own car or bike. */
function forModel(i: ShopItem, ask: Ask): ShopItem {
  const named = (name: string) => i.title.replace(/( — |$)/, ` for ${name}$1`);
  if (ask.car && i.family?.byCar?.[ask.car.slug]) return { ...forCar(i, ask.car.slug), title: named(findModelBySlug(ask.car.slug)?.name ?? ask.car.name), hasOptions: false, family: undefined };
  const m = ask.bike?.covers.find((c) => c.colour === (i.family?.colour ?? null) && i.title.startsWith(c.familyName))?.member;
  if (!m) return i;
  return { ...i, slug: m.slug, href: m.href, price: m.price, mrp: m.mrp, priceFrom: false, hasOptions: false, buyable: m.buyable, availability: m.availability, image: m.image.kind === "none" ? i.image : m.image, title: named(ask.bike!.name), family: undefined };
}

/* ------------------------------------------------------------- the reply */

export function describeFound(ask: Ask, f: FoundProducts, shop: ShopWords): string {
  const what = naming(f.used.filter((w) => w !== "car" && w !== "bike"), ask.vehicle, shop.kind);
  const whose = ask.car?.name ?? ask.bike?.name ?? null;
  const forWhom = whose ? ` for your ${whose}` : "";
  const top = f.items[0]!;
  const lines: string[] = [];
  if (ask.corrected) lines.push(`Showing results for “${ask.corrected}”.`);
  if (f.onlyCovers) lines.push("For bikes and scooters we only have covers right now.");
  const range = budgetWords(ask.min, ask.cheaper ? null : ask.max);
  const colour = f.dropped.filter((w) => COLOURS.has(w));
  if (colour.length) lines.push(`We don't have it in ${colour.join(" or ")}.`);
  if (ask.topic === "warranty") lines.push("Where a product has a warranty, its page shows it.");
  if (f.overBudget) lines.push(`We have no ${what}${forWhom} ${range}. The closest is ${inr(top.price!)}.`);
  else {
    const n = f.items.length;
    const order = ask.cheaper || ask.sort === "price_asc" ? ", lowest price first" : ask.sort === "discount" ? ", biggest saving first" : ask.sort === "price_desc" ? ", highest price first" : "";
    const first = `${top.title}, ${top.priceFrom ? "from " : ""}${inr(top.price!)}${top.seller ? `, sold by ${top.seller.name}` : ""}.`;
    if (n === 1) lines.push(`Here is one match: ${first}`);
    else lines.push(`Here are ${n} matches: ${what}${forWhom}${range ? ` ${range}` : ""}${order}.`, `First one: ${first}`);
  }
  if (ask.otherBikes.length) lines.push(`Another model? We also have covers for ${ask.otherBikes.slice(0, 3).join(", ")}.`);
  if (whose && ask.words.length === 0 && ask.vehicle === "car") lines.push("What do you need: a cover, floor mats, seat covers, speakers?");
  if (!whose) {
    const both = isBody(ask.words) && ask.vehicle === null;
    lines.push(both ? "Is it for a car or a bike? Tell me the model and I'll show its exact price." : ask.vehicle === "bike" ? "Tell me your bike or scooter model for its exact cover." : "Tell me your car to see what fits it.");
  }
  return lines.join(" ");
}

/** The shop's words, with the bikes' names and the words that say which question it is. */
export const wordsFor = (items: ShopItem[], bikes: Bike[]): ShopWords =>
  shopWords(items, docOf, [...bikes.map((b) => b.name), ...TOPIC_WORDS, "cancel", "cancellation", "invoice", "policy", "scooter", "scooty", "motorcycle", "cheapest", "premium", "waterproof"]);
