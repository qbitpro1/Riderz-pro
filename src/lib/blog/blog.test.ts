import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { pageTitle } from "@/lib/data/seo";
import { SHELVES, shelfHref } from "@/lib/data/shelves";
import { shelfText } from "@/lib/data/shelf-texts";
import { DEPARTMENTS, departmentHref } from "@/lib/data/taxonomy";
import { CATEGORIES } from "@/lib/data/recoil";
import { studioHidden } from "@/lib/data/studio";
import { ARTICLES, anchor, articleHref, articleTexts, findArticle, plain } from "./index";
import { rssFeed } from "./feed";
import { articleLd } from "./ld";

vi.mock("server-only", () => ({}));

const ROOT = path.resolve(__dirname, "../../..");

/** Every page an article may link to: no address is made up, and none is a hidden workshop page. */
const PAGES = new Set([
  "/shop", "/blog", "/contact", "/faq", "/autoform", "/recoil", "/build-audio", "/brands", "/garage", "/support/returns", "/support/shipping", "/support/warranty",
  ...DEPARTMENTS.map((d) => departmentHref(d.slug)),
  ...SHELVES.map(shelfHref),
  ...CATEGORIES.map((c) => `/recoil/${c.slug}`),
  ...ARTICLES.map((a) => articleHref(a.slug)),
]);
const linksIn = (texts: string[]) => texts.flatMap((t) => [...t.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map((m) => m[1]));

/** Things we can't know, don't offer or don't mention. */
const BANNED: [string, RegExp][] = [
  ["a rank or superlative of our own", /\b(no\.? ?1|number one|india'?s (best|largest|leading|no)|world[- ]class|guaranteed|cheapest|lowest price in)\b/i],
  ["a rating or a review", /\b\d(\.\d)? ?(stars?|\/ ?5)\b|customers (love|say)/i],
  ["a test we didn't do", /\b(we|our team) (have |has )?(tested|measured|tried|found that)|lab[- ]tested|in our tests?|our experts?\b/i],
  ["a certificate", /\b(ISI|BIS|ISO|ARAI)[- ](mark|certified|approved)/i],
  ["a waterproof claim about our covers", /\bour [a-z -]*covers? (is|are) (100% )?waterproof/i],
  ["tax or the grievance officer", /\bGST\b|grievance/i],
  ["workshop work", /\b(PPF|paint protection film|body kits?|ECU|remap|build your car)\b/i],
  ["a typed price", /₹|\bRs\.? ?\d|\brupees\b/i],
];

describe("every article", () => {
  it("has its own address, titles and description, at the length search results show", () => {
    for (const key of ["slug", "title", "metaTitle", "description"] as const) expect(new Set(ARTICLES.map((a) => a[key])).size, key).toBe(ARTICLES.length);
    for (const a of ARTICLES) {
      expect(a.slug, a.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      const t = pageTitle(a.metaTitle);
      expect(typeof t === "string" ? t : (t as { absolute: string }).absolute, "not cut off").toBe(a.metaTitle);
      expect(a.description.length, a.slug).toBeGreaterThanOrEqual(70);
      expect(a.description.length, a.slug).toBeLessThanOrEqual(165);
      expect(a.date, a.slug).toMatch(/^20\d\d-\d\d-\d\d$/);
      if (a.updated) expect(a.updated > a.date, a.slug).toBe(true);
    }
  });

  it("is listed", () => {
    const files = readdirSync(path.join(__dirname, "articles")).filter((f) => f.endsWith(".ts"));
    expect(files.length).toBe(ARTICLES.length);
  });

  it("links only to pages that exist, and to at least one shelf and one other article", () => {
    for (const a of ARTICLES) {
      const links = [...linksIn(articleTexts(a)), ...a.shop.map((s) => s.href)];
      for (const l of links) {
        expect(PAGES.has(l.split("#")[0]), `${a.slug} links to ${l}`).toBe(true);
        expect(studioHidden(l), l).toBe(false);
      }
      expect(a.shop.length, a.slug).toBeGreaterThan(0);
      expect(a.related.length, a.slug).toBeGreaterThanOrEqual(2);
      for (const r of a.related) expect(findArticle(r) && r !== a.slug, `${a.slug} → ${r}`).toBeTruthy();
      for (const s of a.sources ?? []) expect(s.url).toMatch(/^https:\/\//);
    }
  });

  it("shows products only from shelves that exist", () => {
    const keys = new Set(SHELVES.map((s) => `${s.department}/${s.slug}`));
    for (const a of ARTICLES)
      for (const b of a.blocks) {
        if ("products" in b) expect(keys.has(b.products.shelf), `${a.slug}: ${b.products.shelf}`).toBe(true);
        if ("from" in b) {
          expect(keys.has(b.from.shelf), a.slug).toBe(true);
          expect(b.from.text).toContain("{price}");
        }
      }
  });

  it("has headings with addresses of their own, and tables with full rows", () => {
    for (const a of ARTICLES) {
      const ids = a.blocks.flatMap((b) => ("h2" in b ? [anchor(b.h2)] : []));
      expect(ids.length, a.slug).toBeGreaterThanOrEqual(3);
      expect(new Set([...ids, "common-questions", "sources", "related"]).size, a.slug).toBe(ids.length + 3);
      for (const b of a.blocks) if ("table" in b) for (const r of b.table.rows) expect(r.length, `${a.slug}: ${r[0]}`).toBe(b.table.head.length);
    }
  });

  it("makes no claim we can't stand behind", () => {
    for (const a of ARTICLES) for (const t of articleTexts(a)) for (const [what, re] of BANNED) expect(plain(t), `${a.slug}: ${what}`).not.toMatch(re);
    for (const s of SHELVES) for (const t of JSON.stringify(shelfText(s)).split('"')) for (const [what, re] of BANNED) expect(t, `${s.slug}: ${what}`).not.toMatch(re);
  });

  it("has a picture of ours, with its real size and big enough for Google (50,000 pixels)", async () => {
    for (const a of ARTICLES) {
      const file = path.join(ROOT, "public", a.image.src);
      expect(existsSync(file), a.image.src).toBe(true);
      const m = await sharp(readFileSync(file)).metadata();
      expect([m.width, m.height], a.image.src).toEqual([a.image.width, a.image.height]);
      expect(m.width! * m.height!).toBeGreaterThan(50_000);
      expect(a.image.alt.length).toBeGreaterThan(15);
    }
  });

  it("tells Google what it is", () => {
    for (const a of ARTICLES) {
      const ld = articleLd(a);
      expect(ld.headline).toBe(a.title);
      expect(Number.isNaN(Date.parse(ld.datePublished))).toBe(false);
      expect(ld.datePublished).toMatch(/\+05:30$/);
      expect(ld.author).toMatchObject({ "@type": "Organization", name: "Riderzpro team" });
      expect(ld.image.every((i) => i.startsWith("https://riderzpro.com/"))).toBe(true);
    }
  });
});

it("the feed has every article, safely written", () => {
  const xml = rssFeed();
  expect(xml.match(/<item>/g)).toHaveLength(ARTICLES.length);
  for (const a of ARTICLES) expect(xml).toContain(`<link>https://riderzpro.com${articleHref(a.slug)}</link>`);
  expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|quot;)/);
});

describe("shelf pages", () => {
  it("have their own words, and guides and links that exist", () => {
    const texts = SHELVES.map(shelfText);
    expect(new Set(texts.map((t) => t.title)).size).toBe(SHELVES.length);
    for (const t of texts) {
      expect(t.title.replace("{models}", "70").length, t.title).toBeLessThanOrEqual(65);
      expect(t.description.length, t.title).toBeGreaterThanOrEqual(100);
      expect(t.description.length, t.title).toBeLessThanOrEqual(170);
      for (const g of t.guides) expect(findArticle(g), g).toBeDefined();
      for (const s of t.see) expect(PAGES.has(s.href), s.href).toBe(true);
    }
  });
});
