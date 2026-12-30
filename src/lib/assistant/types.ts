/**
 * AI shopping assistant: what the browser sends and gets back. Client-safe.
 * The server side is src/lib/server/assistant/*.
 *
 * The browser keeps the conversation (text only) and sends it with each question; the server
 * re-checks every limit. Products the assistant showed travel back as ids so it can refer to them.
 */

export const ASSISTANT_MAX_TURNS = 12;
export const ASSISTANT_MAX_CHARS = 600;

export type AssistantMessage = { role: "user" | "assistant"; content: string; products?: string[] };

/** A page that answers more fully, shown under the reply: a guide. */
export type AssistantLink = { href: string; label: string };

/** Starters shown before the first question. */
export const WEB_STARTERS = [
  "Car cover for my Creta",
  "Activa cover in black",
  "Which cover is best for rain?",
  "What's your return policy?",
];

export const STORE_STARTERS = [
  "Show me dashcams",
  "Seat covers for my car",
  "What's the best value here?",
  "5000 tak ka dashcam dikhao",
];
