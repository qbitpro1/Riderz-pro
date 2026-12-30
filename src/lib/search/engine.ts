import { ALL_MODELS } from "@/lib/data/vehicles";

/**
 * THE SEARCH, one for the website's shop, its search panel and the buyer app.
 *
 * It takes any list whose entries can say what they are (`Doc`) and returns the ones that match every
 * word asked for, best first. It understands
 *   - a car's name as a car: "swift car cover" is covers that fit a Swift
 *   - other words for the same thing (SAME below): headlight and headlamp, stereo and head unit
 *   - words written together or apart: floormat, wagonr, spl 4200, xuv 700
 *   - small typing mistakes, when the word as typed is found nowhere: "seat covr", "fortunar"
 * No catalogue data here; client-safe.
 */

export type Doc = {
  /** Title, type and model number: what the thing is. */
  main: string;
  /** The name alone, for telling "speakers" from "speaker wire" (isOfKind). */
  title?: string;
  /** Brand and department: where it belongs. */
  shelf: string;
  /** Everything else that may be searched. */
  text: string;
  /** What kind of thing it is, in a word or two: "Dash cams". */
  type?: string;
  code?: string | null;
  price?: number | null;
  /** Car model slugs it is made for, or "universal". */
  fitment: string[];
  buyable: boolean;
  /** Extra points, for entries that are not products. */
  boost?: number;
};

export type Found<T> = {
  items: T[];
  /** The car the search names. */
  car: string | null;
  /** The search as it was understood, when a typing mistake was put right: "seat cover". */
  corrected: string | null;
  /** When nothing matches every word: what matches most of them, best first. Otherwise empty. */
  close: T[];
};

/* --------------------------------------------------------------- words */

/** Lower case words; "6.5" and "spl4200.4" stay whole, "4ch" and "4-channel" become the same. */
export function clean(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/(\d)\s*[×x*]\s*(?=\d)/g, "$1x")
    .replace(/(\d)\s*(?:-\s*)?ch(?:annels?)?\b/g, "$1 channel")
    .replace(/(\d)\.(?=\d)/g, "$1\u0001")
    .replace(/[^a-z0-9\u0001]+/g, " ")
    .replace(/\u0001/g, ".")
    .trim();
}

/** covers → cover, boxes → box, batteries → battery; glass and gps stay. */
function stem(w: string): string {
  if (w.length < 4 || /\d/.test(w) || /(ss|us|is)$/.test(w)) return w;
  if (w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (/(x|ch|sh|ss)es$/.test(w)) return w.slice(0, -2);
  return w.endsWith("s") ? w.slice(0, -1) : w;
}

const wordsOf = (s: string) => clean(s).split(" ").filter(Boolean);
const stems = (s: string) => wordsOf(s).map(stem);

/** Say nothing about the product. They only count when there is nothing else to go by. */
const FILLER = new Set(
  ("a an and any accessory part product item best buy by cheap cheapest car for from in inch inche me my need new nice of on online or price rate shop show the to want with " +
    "ka ke ki liye chahiye wala wali gaadi gadi").split(" "),
);

/**
 * Other words for the same thing, left as shoppers type them, right as products may be named. Any one
 * of the right-hand sides will do; one with "~" counts less, for what is only near it. Plurals and small typing mistakes need no line of their own.
 */
const SAME: Record<string, string[]> = {
  "car cover": ["body cover", "car cover", "~cover"],
  "body cover": ["body cover", "car cover"],
  "rain cover": ["body cover", "car cover"],
  "bike cover": ["bike cover", "scooter cover", "motorcycle cover", "two wheeler cover"],
  "scooty cover": ["bike cover", "scooter cover", "two wheeler cover"],
  "scooter cover": ["bike cover", "scooter cover", "two wheeler cover"],
  bike: ["bike", "two wheeler", "motorcycle", "scooter"],
  motorcycle: ["bike", "two wheeler", "motorcycle"],
  headlight: ["headlight", "headlamp"],
  "head light": ["headlight", "headlamp"],
  "head lamp": ["headlight", "headlamp"],
  headlamp: ["headlight", "headlamp"],
  light: ["light", "lamp", "lighting", "bulb"],
  lamp: ["lamp", "light"],
  bulb: ["bulb"],
  "fog light": ["fog lamp", "fog light"],
  indicator: ["indicator", "drl"],
  foglamp: ["fog lamp"],
  mat: ["mat", "carpet"],
  "foot mat": ["foot mat", "floor mat", "~mat"],
  footmat: ["foot mat", "floor mat", "~mat"],
  "floor mat": ["floor mat", "foot mat", "~mat"],
  floormat: ["floor mat", "foot mat", "~mat"],
  "car mat": ["foot mat", "floor mat", "~mat"],
  carpet: ["carpet", "mat"],
  tyre: ["tyre", "tire"],
  tire: ["tyre", "tire"],
  "air pump": ["air compressor", "inflator"],
  "tyre pump": ["air compressor", "inflator"],
  inflator: ["air compressor", "inflator"],
  "tyre inflator": ["air compressor", "inflator"],
  stereo: ["head unit", "stereo"],
  "car stereo": ["head unit", "stereo"],
  "music system": ["head unit", "stereo", "speaker", "sound bar"],
  "android player": ["android head unit", "head unit"],
  "android system": ["android head unit", "head unit"],
  "android auto": ["android head unit", "android auto", "head unit"],
  "android screen": ["android head unit", "head unit"],
  "touch screen": ["head unit", "touch screen", "touchscreen"],
  touchscreen: ["head unit", "touch screen", "touchscreen"],
  infotainment: ["head unit", "infotainment"],
  headunit: ["head unit"],
  dashcam: ["dash cam", "dash camera"],
  "dash cam": ["dash cam", "dash camera"],
  "dash camera": ["dash cam", "dash camera"],
  "dashboard camera": ["dash cam", "dash camera"],
  "parking camera": ["reverse camera", "parking camera"],
  "back camera": ["reverse camera"],
  "rear camera": ["reverse camera", "rear camera"],
  "reversing camera": ["reverse camera"],
  "reverse cam": ["reverse camera"],
  amp: ["amplifier"],
  woofer: ["woofer", "subwoofer"],
  bass: ["subwoofer", "bass"],
  "bass tube": ["subwoofer"],
  damping: ["damping", "dampening", "deadening"],
  dampening: ["damping", "dampening", "deadening"],
  "sound proofing": ["sound deadening", "sound absorbing", "dampening", "damping"],
  soundproofing: ["sound deadening", "sound absorbing", "dampening", "damping"],
  perfume: ["air purifier", "odour eliminator", "odour", "perfume"],
  freshener: ["air purifier", "odour eliminator", "odour", "freshener"],
  "air freshener": ["air purifier", "odour", "freshener"],
  "mobile holder": ["mobile holder", "phone holder", "phone mount", "vent mount"],
  "mobile stand": ["mobile holder", "phone holder", "phone mount", "vent mount"],
  "phone holder": ["mobile holder", "phone holder", "phone mount", "vent mount"],
  "phone mount": ["mobile holder", "phone holder", "phone mount", "vent mount"],
  "phone stand": ["mobile holder", "phone holder", "phone mount", "vent mount"],
  charger: ["charger", "charging"],
  "rain guard": ["door visor", "rain guard"],
  "rain visor": ["door visor", "rain visor"],
  "wind visor": ["door visor"],
  "window visor": ["door visor"],
  "foot step": ["side step", "foot step"],
  footstep: ["side step", "footstep"],
  "foot rest": ["foot rest", "side step"],
  "running board": ["side step", "running board"],
  "luggage carrier": ["roof rack", "luggage carrier"],
  carrier: ["roof rack", "carrier"],
  "window shade": ["sunshade", "sun shade"],
  "sun shade": ["sunshade", "sun shade"],
  curtain: ["sunshade", "sun shade", "curtain"],
  "sun film": ["sun film", "window film"],
  "steering wheel cover": ["steering cover"],
  "steering cover": ["steering cover", "steering wheel cover"],
  "neck pillow": ["neck rest", "neck cushion"],
  "back rest": ["lumbar", "back rest", "cushion"],
  "back support": ["lumbar", "back rest"],
  pillow: ["pillow", "cushion", "neck rest"],
  "ambient light": ["ambient lighting", "ambient light"],
  "led strip": ["led strip", "ambient lighting", "led light bar"],
  "light bar": ["light bar", "led bar"],
  "led bar": ["light bar", "led bar"],
  silencer: ["exhaust", "silencer"],
  "cleaning cloth": ["microfiber cloth", "micro fiber cloth", "microfibre"],
  microfiber: ["microfiber", "micro fiber", "microfibre"],
  microfibre: ["microfiber", "micro fiber", "microfibre"],
  "tissue holder": ["tissue box", "tissue"],
  wiring: ["wiring", "wire", "cable"],
  "dicky mat": ["boot mat"],
  "alloy wheel": ["alloy wheel", "alloy"],
};
type Way = { words: string[]; loose: boolean };
const way = (s: string): Way => ({ words: stems(s), loose: s.startsWith("~") });
const PHRASES = new Map(Object.entries(SAME).map(([k, v]) => [stems(k).join(" "), v.map((x) => way(x))]));

/* ---------------------------------------------------------------- cars */

const squash = (s: string) => clean(s).replace(/[ .]/g, "");
const MODELS = new Map(ALL_MODELS.map((m) => [squash(m.name), { slug: m.slug, name: ` ${clean(m.name)} `, make: wordsOf(m.brand) }]));
const MAKES = new Map<string, Set<string>>();
for (const m of ALL_MODELS) for (const w of wordsOf(m.brand)) MAKES.set(w, (MAKES.get(w) ?? new Set()).add(m.slug));

type Read = { car: string | null; carName: string; make: string | null; words: string[] };

/** The car, or only its make, that a search names (the longest name wins: "thar roxx" before "thar"), and the words left. */
export function readSearch(q: string): Read {
  const words = wordsOf(q.slice(0, 80));
  for (let n = Math.min(4, words.length); n > 0; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const m = MODELS.get(squash(words.slice(i, i + n).join(" ")));
      if (!m) continue;
      const left = [...words.slice(0, i), ...words.slice(i + n)].filter((w) => !m.make.includes(w));
      return { car: m.slug, carName: m.name, make: null, words: left };
    }
  }
  const make = words.find((w) => MAKES.has(w)) ?? null;
  return { car: null, carName: "", make, words: make ? words.filter((w) => !MAKES.get(make) || MAKES.get(w) === undefined) : words };
}

/* ------------------------------------------------------------- matching */

type Field = { spaced: string; joined: string };
type Prepared = { doc: Doc; main: Field; shelf: Field; text: Field; type: string; code: string };
const field = (s: string): Field => {
  const w = stems(s);
  return { spaced: ` ${w.join(" ")} `, joined: w.join("") };
};
const known = new WeakMap<object, Prepared>();
function prepare<T extends object>(item: T, toDoc: (item: T) => Doc): Prepared {
  let p = known.get(item);
  if (!p) {
    const doc = toDoc(item);
    p = { doc, main: field(doc.main), shelf: field(doc.shelf), text: field(doc.text), type: stems(doc.type ?? "").join(" "), code: squash(doc.code ?? "") };
    known.set(item, p);
  }
  return p;
}

function has(f: Field, w: string): boolean {
  // A short number is a size or a count: "10" isn't 100A, "4" isn't 4200.
  if (/^\d{1,3}(\.\d+)?$/.test(w)) return f.spaced.includes(` ${w} `);
  if (f.spaced.includes(` ${w}`)) return true;
  if (w.length < 4) return false;
  return f.spaced.includes(w) || (w.length > 4 && f.joined.includes(w.replace(/\./g, "")));
}

/** One thing the search asks for, and the ways a product may say it. */
type Need = { typed: string; ways: Way[]; filler: boolean };

/** 3 the product is that, 2 it is on that shelf, 1 its description mentions it, 0 no. */
function level(p: Prepared, need: Need): number {
  let best = 0;
  for (const { words, loose } of need.ways) {
    const main = words.every((w) => has(p.main, w));
    if (main && !loose) return 3;
    if (loose) best = Math.max(best, main ? 1 : 0);
    else if (best < 2 && words.every((w) => has(p.main, w) || has(p.shelf, w))) best = 2;
    else if (best < 1 && words.every((w) => has(p.text, w) || has(p.main, w) || has(p.shelf, w))) best = 1;
  }
  return best;
}

function needsOf(words: string[]): Need[] {
  const st = words.map(stem);
  const out: Need[] = [];
  for (let i = 0; i < st.length; ) {
    let n = Math.min(3, st.length - i);
    for (; n > 0; n--) {
      const ways = PHRASES.get(st.slice(i, i + n).join(" "));
      if (!ways) continue;
      out.push({ typed: words.slice(i, i + n).join(" "), ways: [...ways, { words: st.slice(i, i + n), loose: false }], filler: false });
      break;
    }
    if (n === 0) {
      out.push({ typed: words[i]!, ways: [{ words: [st[i]!], loose: false }], filler: FILLER.has(st[i]!) || /^(19|20)\d\d$/.test(st[i]!) });
      n = 1;
    }
    i += n;
  }
  return out;
}

/* ------------------------------------------------------ typing mistakes */

/** Changes, slips and swapped neighbours between two words, counted up to `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const swap = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + swap);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2]! + 1);
      row.push(d);
    }
    if (Math.min(...row) > max) return max + 1;
    before = last;
    last = row;
  }
  return last[b.length]!;
}

/** Every word a search could have meant, with how many entries use it as a name. */
function vocabulary(list: Prepared[]): Map<string, number> {
  const count = new Map<string, number>();
  const add = (w: string, n: number) => void (w.length > 3 && !/\d/.test(w) && count.set(w, (count.get(w) ?? 0) + n));
  for (const p of list) {
    for (const w of new Set(p.main.spaced.trim().split(" "))) add(w, 3);
    for (const w of new Set(p.shelf.spaced.trim().split(" "))) add(w, 1);
  }
  for (const k of PHRASES.keys()) for (const w of k.split(" ")) add(w, 2);
  for (const m of MODELS.keys()) add(m, 4);
  for (const m of MAKES.keys()) add(m, 4);
  return count;
}

function nearest(typed: string, words: Map<string, number>): string | null {
  const w = stem(typed);
  if (w.length < 4 || /\d/.test(w)) return null;
  const max = w.length < 7 ? 1 : 2;
  let best: { word: string; d: number; n: number } | null = null;
  for (const [word, n] of words) {
    const d = distance(w, word, max);
    // The first letter is rarely the wrong one; when it is, allow only that one slip.
    if (d > max || (d > 1 && word[0] !== w[0])) continue;
    if (!best || d < best.d || (d === best.d && n > best.n)) best = { word, d, n };
  }
  return best?.word ?? null;
}

/* -------------------------------------------------------------- search */

const nothing = <T>(items: T[], car: string | null = null): Found<T> => ({ items, car, corrected: null, close: [] });

const UNDER = /\b(?:under|below|within|upto|up to|less than)\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*)\s*(k|thousand)?\b/i;

export function search<T extends object>(items: T[], q: string, toDoc: (item: T) => Doc): Found<T> {
  // "seat covers under 5000": a price, not two more words.
  const under = UNDER.exec(q);
  const most = under ? Number(under[1]!.replace(/,/g, "")) * (under[2] ? 1000 : 1) : null;
  if (under) q = q.replace(under[0], " ");
  let read = readSearch(q);
  if (!read.car && !read.make && read.words.length === 0 && most === null) return nothing(items);
  const list = items.map((item) => prepare(item, toDoc));

  // A word that no product, department or car knows is taken for a typing mistake.
  let corrected: string | null = null;
  const unknown = needsOf(read.words).filter((n) => !n.filler && !list.some((p) => level(p, n) > 0));
  if (unknown.length > 0) {
    const vocab = vocabulary(list);
    let text = clean(q.slice(0, 80));
    for (const n of unknown) {
      for (const typed of n.typed.split(" ")) {
        if (vocab.has(stem(typed))) continue;
        const meant = nearest(typed, vocab);
        if (meant) text = ` ${text} `.replace(` ${typed} `, ` ${meant} `).trim();
      }
    }
    if (text !== clean(q.slice(0, 80))) {
      corrected = text;
      read = readSearch(text);
    }
  }

  const { car, carName, make } = read;
  const makeCars = make ? MAKES.get(make)! : null;
  const all = needsOf(read.words);
  const telling = all.filter((n) => !n.filler);
  const needs = telling.length > 0 || car || make || most !== null ? telling : all;
  const codes = [squash(q), ...read.words.map(squash)].filter((w) => w.length > 3 && /\d/.test(w) && /[a-z]/.test(w));

  const phrase = needs.map((n) => stems(n.typed).join(" ")).join(" ");
  const hits: { item: T; score: number }[] = [];
  const near: { item: T; score: number }[] = [];
  items.forEach((item, i) => {
    const p = list[i]!;
    const { doc } = p;
    let score = doc.boost ?? 0;
    if (most !== null && (doc.price == null || doc.price > most)) return;
    if (makeCars) {
      const made = doc.fitment.some((f) => makeCars.has(f));
      const named = [p.main, p.shelf, p.text].some((f) => f.spaced.includes(` ${make} `));
      if (!made && !named && !doc.fitment.includes("universal")) return;
      score += made ? 60 : doc.fitment.includes("universal") ? 20 : 0;
    }
    if (car) {
      const named = [p.main, p.shelf, p.text].some((f) => f.spaced.includes(carName));
      const made = doc.fitment.includes(car);
      if (!named && !made && !doc.fitment.includes("universal")) return;
      // Made for it, then what fits every car, then what names this one without its maker listing it.
      score += made ? 60 : doc.fitment.includes("universal") ? 20 : 0;
    }
    const levels = needs.map((n) => level(p, n));
    const met = levels.filter((l) => l > 0).length;
    if (met < needs.length && (met === 0 || needs.length < 2)) return;
    // What can be bought comes first, unless it matches much less well.
    score += (doc.buyable ? 600 : 0) + (needs.length ? 500 * Math.min(...levels.filter((l) => l > 0)) : 0);
    for (const l of levels) score += l * 5;
    for (const w of all) if (w.ways.at(-1)!.words.every((x) => p.main.spaced.includes(` ${x}`))) score += 4; // in the shopper's own words
    if (phrase && p.main.spaced.includes(` ${phrase} `)) score += 60; // word for word
    if (p.type && needs.some((n) => n.ways.some((w) => !w.loose && w.words.join(" ") === p.type))) score += 50; // that very kind of thing
    // The model number beats everything.
    if (p.code && codes.some((c) => p.code.startsWith(c))) score += 3000;
    if (met === needs.length) hits.push({ item, score });
    else near.push({ item, score: score + met * 2000 });
  });

  const order = (h: { item: T; score: number }[]) => h.sort((a, b) => b.score - a.score).map((x) => x.item);
  return { items: order(hits), car, corrected: hits.length > 0 ? corrected : null, close: hits.length > 0 ? [] : order(near).slice(0, 8) };
}

/* ------------------------------------------- for Ask AI, which reads whole sentences */

export type ShopWords = {
  /** The text with its typing mistakes put right, by the words this shop uses. `also`: words that are right as they are. */
  fix: (text: string, also: (word: string) => boolean) => string;
  /** Does this word name a kind of product ("mat", "speaker"), not a quality or a use? */
  kind: (word: string) => boolean;
  /** Do these words hold a product's name of several words ("sun shade", "back rest")? */
  phrase: (words: string[]) => boolean;
};

export function shopWords<T extends object>(items: T[], toDoc: (item: T) => Doc, more: string[] = []): ShopWords {
  const list = items.map((i) => prepare(i, toDoc));
  const vocab = vocabulary(list);
  for (const w of more.flatMap(stems)) if (w.length > 3 && !/\d/.test(w)) vocab.set(w, (vocab.get(w) ?? 0) + 3);
  const seen = new Set([...vocab.keys(), ...list.flatMap((p) => p.text.spaced.split(" ")), ...more.flatMap(stems)]);
  const kinds = new Set([...list.flatMap((p) => p.type.split(" ")), ...[...PHRASES.keys()].filter((k) => !k.includes(" "))]);
  const known = (w: string) => seen.has(stem(w)) || seen.has(w);
  const fix = (text: string, also: (word: string) => boolean) => {
    const right = (w: string) => w.length < 4 || /\d/.test(w) || known(w) || also(w) || also(stem(w));
    return clean(text)
      .split(" ")
      .map((w) => {
        if (right(w)) return w;
        // "carcover": two words written as one.
        for (let i = 3; i <= w.length - 3; i++) {
          const [a, b] = [w.slice(0, i), w.slice(i)];
          if ((known(a) || also(a)) && known(b) && (a.length > 3 || a === "car")) return `${a} ${b}`;
        }
        return nearest(w, vocab) ?? w;
      })
      .join(" ");
  };
  return { fix, kind: (w) => kinds.has(stem(w)), phrase: (ws) => needsOf(ws).some((n) => n.typed.includes(" ")) };
}

/**
 * Is the product itself what these words name, rather than something for it? The last word must close its type or
 * its title: "speakers" are "Coaxial speakers", not "Speaker wire".
 */
export function isOfKind<T extends object>(item: T, toDoc: (item: T) => Doc, words: string[]): boolean {
  const p = prepare(item, toDoc);
  const needs = needsOf(words);
  if (needs.length === 0 || !needs.every((n) => level(p, n) >= 2)) return false;
  const title = stems((p.doc.title ?? p.doc.main).split(/[,(—]/)[0]!.replace(/\s*-\s*(?:front|rear|painted)\b.*/i, "")).join(" ");
  return needs.at(-1)!.ways.some((w) => !w.loose && [p.type, title].some((t) => ` ${t}`.endsWith(` ${w.words.join(" ")}`)));
}
