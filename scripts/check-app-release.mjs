#!/usr/bin/env node
/**
 * Is a site ready for the buyer app? Only reads public pages; changes nothing.
 *
 *   node scripts/check-app-release.mjs https://riderzpro.com
 *   node scripts/check-app-release.mjs --texts        lengths of the store texts
 */
import { readFileSync } from "node:fs";

const arg = process.argv[2] ?? "";
let bad = 0;
const say = (state, what, detail = "") => {
  if (state === "NO") bad++;
  console.log(`${{ ok: "ok   ", NO: "NO   ", look: "look " }[state]} ${what}${detail ? `: ${detail}` : ""}`);
};

if (arg === "--texts") {
  const md = readFileSync(new URL("../mobile/store/listing.md", import.meta.url), "utf8");
  for (const m of md.matchAll(/### ([^\n]*?) \((\d+)( bytes)?[^)]*\)\n```\n([\s\S]*?)\n```/g)) {
    const [, name, max, bytes, text] = m;
    const n = bytes ? Buffer.byteLength(text) : [...text].length;
    say(n <= Number(max) ? "ok" : "NO", name, `${n} of ${max}`);
  }
  process.exit(bad ? 1 : 0);
}
if (!/^https?:\/\/[^/\s]+$/.test(arg)) {
  console.error("Give a site, such as https://riderzpro.com");
  process.exit(1);
}

const get = async (path, headers = {}) => {
  try {
    const r = await fetch(arg + path, { headers, redirect: "manual", signal: AbortSignal.timeout(15_000) });
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* a page */ }
    return { status: r.status, text, json };
  } catch (err) {
    return { status: 0, text: "", json: null, error: err.cause?.code ?? err.message };
  }
};
const app = (path) => get(`/api/app/v1${path}`, { "x-riderzpro-app": "android/1.0.0" });

say(arg.startsWith("https://") ? "ok" : "NO", "Encrypted address (https)", "phones refuse plain http");
const c = (await app("/config")).json?.config;
say(c ? "ok" : "NO", "The app's API is there", c ? "" : "the app branch isn't on this site yet");
if (c) {
  say(c.payments.online || c.payments.cod ? "ok" : "NO", "A way to pay", [c.payments.online && "online", c.payments.cod && "cash on delivery"].filter(Boolean).join(", ") || "none");
  if (!c.payments.online) say("look", "Online payment is off", "fine for a cash-only start");
  const { codes, passwordSignUp } = c.signIn;
  say(codes.mobile || passwordSignUp.mobile ? "ok" : "NO", "Sign-in with a mobile number", codes.mobile ? "by code" : "by password");
  const first = (await app("/products?stock=in-stock")).json;
  const n = first?.total ?? 0;
  say(n >= 20 ? "ok" : n >= 1 ? "look" : "NO", "Products that can be ordered", `${n}${n < 20 ? ". An app with this few may be refused by Apple and won't keep buyers" : ""}`);
  const photos = first?.products ?? [];
  const stock = photos.filter((p) => p.image?.url.includes("%2Fmedia%2F")).length;
  say(stock ? "look" : "ok", "Our own photos", stock ? `${stock} of the first ${photos.length} still use stock photos` : "");
}
for (const [path, what] of [["/legal/privacy", "Privacy policy"], ["/legal/delete-account", "Account deletion page (Google asks for it)"], ["/contact", "Support page"]]) {
  const r = await get(path);
  say(r.status === 200 ? "ok" : "NO", what, r.status === 200 ? "" : `${path} answers ${r.status || r.error}`);
}
for (const [path, what] of [["/.well-known/assetlinks.json", "Links open the Android app"], ["/.well-known/apple-app-site-association", "Links open the iPhone app"]]) {
  const r = await get(path);
  say(r.status === 200 && r.json ? "ok" : "look", what, r.status === 200 ? "" : "set after the first store build");
}
console.log(bad ? `\nNOT READY: ${bad} to fix` : "\nREADY (read the lines marked look)");
process.exit(bad ? 1 : 0);
