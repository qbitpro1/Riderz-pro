import { chooseCarCover } from "./articles/choose-car-cover";
import { coverScratches } from "./articles/car-cover-scratches";
import { coverCare } from "./articles/cover-care";
import { bikeCoverSize } from "./articles/bike-cover-size";
import { reversibleCover } from "./articles/reversible-bike-cover";
import { matsExplained } from "./articles/car-mats-explained";
import { cleanMats } from "./articles/clean-car-mats";
import { seatMaterials } from "./articles/seat-cover-materials";
import { seatAirbags } from "./articles/seat-covers-airbags";
import { speakerTypes } from "./articles/component-vs-coaxial";
import { matchAmplifier } from "./articles/match-amplifier";
import { androidStereo } from "./articles/android-stereo";
import type { Article, Block, Topic } from "./types";

export type { Article, Block, Topic } from "./types";

/** Every article, newest first; on the same day, in this order. */
export const ARTICLES: Article[] = [
  chooseCarCover, bikeCoverSize, matsExplained, seatMaterials, coverScratches, speakerTypes,
  reversibleCover, matchAmplifier, coverCare, seatAirbags, cleanMats, androidStereo,
].sort((a, b) => b.date.localeCompare(a.date));

export const TOPICS: Record<Topic, string> = { covers: "Covers", interior: "Mats & seat covers", audio: "Car audio" };

export const articleHref = (slug: string): string => `/blog/${slug}`;
export const findArticle = (slug: string): Article | undefined => ARTICLES.find((a) => a.slug === slug);
export const articlesBySlug = (slugs: string[]): Article[] => slugs.flatMap((s) => findArticle(s) ?? []);

/** Midnight in India on the day it was published or changed. */
export const isoDate = (day: string): string => `${day}T00:00:00+05:30`;
export const readableDate = (day: string): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** A heading's address on the page: "Which size do I need?" → "which-size-do-i-need". */
export const anchor = (heading: string): string => heading.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** The words of a text without its **bold** and [link](/…) marks. */
export const plain = (text: string): string => text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

export function blockTexts(b: Block): string[] {
  if ("p" in b) return [b.p];
  if ("h2" in b) return [b.h2];
  if ("h3" in b) return [b.h3];
  if ("ul" in b) return b.ul;
  if ("ol" in b) return b.ol;
  if ("note" in b) return [b.note];
  if ("table" in b) return [b.table.caption, ...b.table.head, ...b.table.rows.flat()];
  if ("from" in b) return [b.from.text];
  return [b.products.title];
}

/** Every text of an article, for the reading time and the checks. */
export const articleTexts = (a: Article): string[] => [a.title, a.metaTitle, a.description, a.image.alt, ...a.blocks.flatMap(blockTexts), ...a.faq.flatMap((f) => [f.q, f.a])];

/** Minutes to read it at 200 words a minute. */
export const readingMinutes = (a: Article): number => Math.max(1, Math.round(articleTexts(a).map(plain).join(" ").split(/\s+/).length / 200));
