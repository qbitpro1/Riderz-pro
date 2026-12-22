#!/usr/bin/env node
/**
 * How many shoppers the app's API can serve at once. Only against a server on this computer: never the
 * live site, where it would slow real customers down.
 *
 *   node scripts/load-test-app.mjs http://127.0.0.1:3000 [shoppers=50] [seconds=15]
 */
const [base = "", shoppers = "50", seconds = "15"] = process.argv.slice(2);
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base)) {
  console.error("Give a server on this computer, such as http://127.0.0.1:3000");
  process.exit(1);
}
const headers = { "x-riderzpro-app": "android/1.0.0" };
const get = (path) => ({ path, init: { headers } });
const first = await (await fetch(`${base}/api/app/v1/products`, { headers })).json();
const slugs = first.products.map((p) => p).filter((p) => !p.seller).map((p) => p.slug);
const line = first.products.find((p) => p.buyable && !p.hasOptions)?.lineId;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
/** Roughly what a shopping visit asks for. */
const visit = [
  () => get("/home?car=thar"),
  () => get("/categories"),
  () => get("/products?category=interior"),
  () => get("/products?q=car%20cover&car=swift"),
  () => get("/products?cursor=24"),
  () => get(`/products/${pick(slugs)}?car=thar`),
  () => ({ path: "/cart", init: { method: "POST", headers: { ...headers, "content-type": "application/json", "x-forwarded-for": `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.1` }, body: JSON.stringify({ lines: line ? [{ id: line, qty: 1 }] : [] }) } }),
];
const times = [];
let failed = 0;
const end = Date.now() + Number(seconds) * 1000;
await Promise.all(
  Array.from({ length: Number(shoppers) }, async (_, i) => {
    for (let n = i; Date.now() < end; n++) {
      const { path, init } = visit[n % visit.length]();
      const t = performance.now();
      try {
        const r = await fetch(`${base}/api/app/v1${path}`, init);
        await r.arrayBuffer();
        if (!r.ok) failed++;
      } catch {
        failed++;
      }
      times.push(performance.now() - t);
    }
  }),
);
times.sort((a, b) => a - b);
const at = (p) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * p))]);
console.log(`${shoppers} at once: ${Math.round(times.length / Number(seconds))} answers a second, half within ${at(0.5)} ms, 95% within ${at(0.95)} ms, slowest ${at(1)} ms, ${failed} failed`);
if (failed) process.exit(1);
