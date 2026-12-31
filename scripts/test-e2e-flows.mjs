#!/usr/bin/env node
/**
 * End-to-end check that every main flow reaches the database. It starts its own dev server
 * (port 3103) with FAKE Razorpay test keys pointing at a mock Razorpay on this machine, so orders
 * are paid online the way customers pay; no real keys, no money, nothing leaves this machine.
 *
 *   node scripts/test-e2e-flows.mjs        (stop any dev server using this folder first: one database)
 *
 * Sign-in codes are read from the server's console output (development prints them).
 *
 * Flows: customer sign-in by code → profile → car → addresses → saved cart → wishlist → online order
 * paid → order in account; an unapproved shop (named at sign-up) sells on its own screen the same day:
 * counter payment only, screen lock, no payouts or bank, never on the website (shop, search, seller
 * pages, orders), listed under the admin's "Offline only", frozen and unfrozen without being approved;
 * seller sign-up → email/mobile codes → onboarding steps → document
 * uploads → submit → admin queue → approve → product → admin approves product → customer orders and
 * pays → seller moves it → seller stats; admin reports for all sellers and for one; admin freezes the
 * seller with a message → seller locked, sees it → replies with a document → admin reads the reply
 * and the document → admin lifts the freeze; help tickets (customer and seller), coupon, admin cancel
 * with stock back and the payment refunded, notifications, bank change, seller payout, rider delivery
 * with the customer's code and rider payout, GST invoice, catalogue stock, reviews, builds, requests;
 * Google sign-in on the website and in the app, against a stand-in for Google;
 * the buyer app's API: products, token sign-in, account, cart, orders sent twice, payment, home screen.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash, createHmac, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 3103;
const MOCK_PORT = 4601;
const BASE = `http://localhost:${PORT}`;
const LOG = path.join(ROOT, ".data", "e2e-dev.log");
const RUN = Date.now().toString().slice(-6);
// Each run has its own made-up network, so a run soon after another isn't stopped by the limits per address.
const NET = (k) => `10.${k * 100 + (Math.floor(Number(RUN) / 250) % 100)}.${Number(RUN) % 250}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KEY_ID = "rzp_test_E2EFAKE00000001";
const KEY_SECRET = "e2e_fake_key_secret_not_real";
const alnum = (n) => randomBytes(n).toString("base64").replace(/[^A-Za-z0-9]/g, "").slice(0, n).padEnd(n, "X");

const GOOGLE_ID = "e2e-web.apps.googleusercontent.com";
const googleKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });

/** An ID token as Google would sign it. `key` signs it as somebody else. */
function googleToken(claims, key = googleKeys.privateKey) {
  const part = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const text = `${part({ alg: "RS256", kid: "e2e", typ: "JWT" })}.${part({ iss: "https://accounts.google.com", aud: GOOGLE_ID, iat: now, exp: now + 3600, email_verified: true, sub: "1", ...claims })}`;
  return `${text}.${sign("RSA-SHA256", Buffer.from(text), key).toString("base64url")}`;
}

/* ------------------------------------------------- mock Razorpay + own dev server */

const mock = { orders: [], payments: {}, orderPayments: {}, refunds: [], pushes: [], googleCodes: {}, /** true: Razorpay can't be asked about payments. */ silent: false };
const mockServer = http.createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const send = (status, data) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  // The same stand-in plays Expo's push service.
  if (req.url === "/push/send") {
    const list = JSON.parse(body);
    mock.pushes.push(...list);
    return send(200, { data: list.map((m) => (m.to.includes("GONEPHONE") ? { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } } : { status: "ok", id: alnum(20) })) });
  }
  // And Google: its public keys, and the website's swap of a code for a token.
  if (req.url === "/google/keys") return send(200, { keys: [{ ...googleKeys.publicKey.export({ format: "jwk" }), kid: "e2e", alg: "RS256", use: "sig" }] });
  if (req.url === "/google/token") {
    const f = new URLSearchParams(body);
    const given = mock.googleCodes[f.get("code")];
    const proof = createHash("sha256").update(f.get("code_verifier") ?? "").digest("base64url");
    if (!given || given.challenge !== proof || given.redirect !== f.get("redirect_uri") || f.get("client_secret") !== "e2e-not-a-real-secret") return send(400, { error: "invalid_grant" });
    delete mock.googleCodes[f.get("code")];
    return send(200, { id_token: googleToken(given.claims) });
  }
  if (req.headers.authorization !== "Basic " + Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString("base64")) {
    return send(401, { error: { code: "BAD_REQUEST_ERROR", description: "Authentication failed" } });
  }
  const url = new URL(req.url, "http://mock");
  let m;
  if (req.method === "POST" && url.pathname === "/v1/orders") {
    const b = JSON.parse(body);
    const o = { id: `order_${alnum(14)}`, entity: "order", amount: b.amount, currency: b.currency, receipt: b.receipt, notes: b.notes, status: "created" };
    mock.orders.push(o);
    return send(200, o);
  }
  if (req.method === "GET" && (m = url.pathname.match(/^\/v1\/payments\/([^/]+)$/))) {
    const p = mock.payments[m[1]];
    return p ? send(200, p) : send(400, { error: { code: "BAD_REQUEST_ERROR", description: "The id provided does not exist" } });
  }
  if (req.method === "GET" && (m = url.pathname.match(/^\/v1\/orders\/([^/]+)\/payments$/))) {
    if (mock.silent) return send(503, { error: { code: "SERVER_ERROR", description: "unavailable" } });
    return send(200, { entity: "collection", items: mock.orderPayments[m[1]] ?? [] });
  }
  if (req.method === "POST" && (m = url.pathname.match(/^\/v1\/payments\/([^/]+)\/refund$/))) {
    const b = JSON.parse(body);
    const r = { id: `rfnd_${alnum(14)}`, entity: "refund", payment_id: m[1], amount: b.amount, status: "processed", notes: b.notes, receipt: b.receipt };
    mock.refunds.push(r);
    return send(200, r);
  }
  send(404, { error: { code: "NOT_FOUND", description: "no such mock route" } });
});
await new Promise((r) => mockServer.listen(MOCK_PORT, "127.0.0.1", r));

mkdirSync(path.dirname(LOG), { recursive: true });
writeFileSync(LOG, "");
const env = {
  ...process.env,
  NODE_ENV: "development",
  PORT: String(PORT),
  ADMIN_USER: "",
  ADMIN_PASSWORD: "",
  OTP_SEND_IN_DEV: "",
  // Most steps here order for more than the 1,000 rupees that cash is limited to beside UPI.
  COD_MAX_TOTAL: "10000",
  UPI_PAYMENTS: "",
  RAZORPAY_KEY_ID: KEY_ID,
  RAZORPAY_KEY_SECRET: KEY_SECRET,
  RAZORPAY_WEBHOOK_SECRET: "",
  RAZORPAY_API_BASE: `http://127.0.0.1:${MOCK_PORT}`,
  EXPO_PUSH_BASE: `http://127.0.0.1:${MOCK_PORT}/push`,
  GOOGLE_CLIENT_ID: GOOGLE_ID,
  GOOGLE_CLIENT_SECRET: "e2e-not-a-real-secret",
  GOOGLE_API_BASE: `http://127.0.0.1:${MOCK_PORT}/google`,
  NEXT_PUBLIC_SITE_URL: "",
  // Not registered for GST, as the business is today. test-invoice.mjs covers the registered side.
  INVOICE_LEGAL_NAME: "",
  INVOICE_GSTIN: "",
  INVOICE_ADDRESS: "",
};
const server = spawn(process.execPath, [path.join(ROOT, "node_modules/next/dist/bin/next"), "dev", "-p", String(PORT)], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
const logFile = createWriteStream(LOG, { flags: "a" });
server.stdout.pipe(logFile);
server.stderr.pipe(logFile);
async function shutdown(code) {
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/t", "/f"]);
  else server.kill("SIGTERM");
  mockServer.close();
  await new Promise((r) => {
    server.once("exit", r);
    setTimeout(r, 8000);
  });
  process.exit(code);
}
let up = false;
for (let i = 0; i < 150 && !up; i++) {
  await sleep(1000);
  try {
    up = (await fetch(`${BASE}/api/health`)).ok;
  } catch {
    /* not up yet */
  }
}
if (!up) {
  console.log("dev server did not start:\n" + readFileSync(LOG, "utf8").slice(-2000));
  await shutdown(1);
}

let passed = 0;
const failures = [];
async function step(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`ok    ${name}`);
  } catch (err) {
    failures.push(name);
    console.log(`FAIL  ${name}\n      ${String(err?.message ?? err).split("\n").slice(0, 6).join("\n      ")}`);
  }
}

/** A tiny client with its own cookie jar (one per person). */
function client(label) {
  const jar = new Map();
  const call = async (method, path, body, { form, headers: more } = {}) => {
    const headers = {
      origin: BASE,
      cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
      "user-agent": `e2e-${label}`,
      // Each run looks like a new visitor, so a re-run isn't stopped by the per-IP order limit.
      "x-forwarded-for": `${NET(0)}.${(label.length * 7) % 250 + 1}`,
      ...more,
    };
    let payload;
    if (form) payload = form;
    else if (body !== undefined) {
      headers["content-type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await fetch(BASE + path, { method, headers, body: payload, redirect: "manual" });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      const k = pair.slice(0, i), v = pair.slice(i + 1);
      if (/max-age=0|expires=thu, 01 jan 1970/i.test(c) || v === "") jar.delete(k);
      else jar.set(k, v);
    }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, json, text };
  };
  const expect = async (want, method, path, body, opts) => {
    const r = await call(method, path, body, opts);
    if (r.status !== want) throw new Error(`${method} ${path} → ${r.status} (wanted ${want}) ${r.text.slice(0, 400)}`);
    return r.json ?? r.text;
  };
  return { call, expect, jar };
}

/**
 * Places an order paid online, the way the checkout does: the order (server-priced, stock reserved),
 * then the customer pays at Razorpay (the mock records a captured payment) and the browser posts the
 * signed result to /api/payments/razorpay/verify. Returns the order response.
 */
async function placePaid(who, body) {
  const r = await who.expect(201, "POST", "/api/orders", { ...body, paymentMethod: "online" });
  const rp = r.payment.razorpayOrderId;
  const pid = `pay_${alnum(14)}`;
  const payment = { id: pid, entity: "payment", order_id: rp, amount: r.payment.amountPaise, currency: "INR", status: "captured", method: "upi", captured: true };
  mock.payments[pid] = payment;
  mock.orderPayments[rp] = [payment];
  const signature = createHmac("sha256", KEY_SECRET).update(`${rp}|${pid}`).digest("hex");
  const v = await who.expect(200, "POST", "/api/payments/razorpay/verify", { razorpay_order_id: rp, razorpay_payment_id: pid, razorpay_signature: signature });
  assert.equal(v.order.paymentStatus, "paid", JSON.stringify(v).slice(0, 300));
  return r;
}

/** What a page shows as text: no scripts, styles or tags. */
const shown = (html) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const NO_GST = /.{0,40}\b(GST(IN)?|[CSI]GST|HSN|tax invoice)\b.{0,30}/i;

/** The newest dev code printed for this target after `since` lines. */
async function codeFor(target, sinceLines) {
  for (let i = 0; i < 40; i++) {
    const lines = readFileSync(LOG, "utf8").split("\n").slice(sinceLines);
    const hit = lines.reverse().find((l) => l.includes("[otp:dev]") && l.includes(` ${target}:`));
    if (hit) return hit.trim().split(" ").pop();
    await sleep(250);
  }
  throw new Error(`no code printed for ${target} in ${LOG}`);
}
const logLines = () => readFileSync(LOG, "utf8").split("\n").length - 1;

// Smallest valid files: a 1x1 PNG and a one-page PDF header (the server sniffs the first bytes).
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const upload = (kind, bytes, name, type) => {
  const f = new FormData();
  f.set("kind", kind);
  f.set("file", new Blob([bytes], { type }), name);
  return f;
};

const mobile = (n) => `9${RUN}${String(n).padStart(3, "0")}`;
const custMobile = mobile(1);
const sellerMobile = mobile(2);
const sellerEmail = `seller${RUN}@example.test`;

const cust = client("customer");
const seller = client("seller");
const admin = client("admin");
const ctx = {};

/* ------------------------------------------------------------- customer */

await step("health: server up and database reachable", async () => {
  const h = await cust.expect(200, "GET", "/api/health");
  assert.equal(h.db, true);
});

await step("customer: sign-in code sent and verified (account created in DB)", async () => {
  const from = logLines();
  await cust.expect(200, "POST", "/api/account/code/send", { identifier: custMobile });
  const code = await codeFor(custMobile, from);
  const bad = await cust.call("POST", "/api/account/code/verify", { identifier: custMobile, code: code === "000000" ? "111111" : "000000" });
  assert.notEqual(bad.status, 200, "a wrong code must be refused");
  const r = await cust.expect(200, "POST", "/api/account/code/verify", { identifier: custMobile, code });
  assert.equal(r.created, true);
  const me = await cust.expect(200, "GET", "/api/account/me");
  ctx.customer = me.customer ?? me.account ?? me;
  assert.ok(JSON.stringify(me).includes(custMobile), "me shows the mobile");
});

await step("customer: profile name saved and read back", async () => {
  await cust.expect(200, "PATCH", "/api/account/profile", { name: "Test Customer" });
  const me = await cust.expect(200, "GET", "/api/account/me");
  assert.ok(JSON.stringify(me).includes("Test Customer"));
});

await step("customer: car saved and read back", async () => {
  const car = { brandSlug: "mahindra", modelSlug: "thar", variant: "LX", year: 2024, label: "Mahindra Thar LX 2024" };
  await cust.expect(200, "PUT", "/api/account/car", { car });
  const me = await cust.expect(200, "GET", "/api/account/me");
  assert.ok(JSON.stringify(me).includes("Mahindra Thar LX 2024"));
});

await step("customer: addresses add / edit / list / delete", async () => {
  const a = { label: "Home", name: "Test Customer", mobile: custMobile, address: "12 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038", isDefault: true };
  const created = await cust.expect(201, "POST", "/api/account/addresses", a);
  const id = created.address?.id;
  assert.ok(id, "address id returned");
  await cust.expect(201, "POST", "/api/account/addresses", { ...a, label: "Office", address: "4th floor, Prestige Tower", isDefault: false });
  await cust.expect(200, "PUT", `/api/account/addresses/${id}`, { ...a, city: "Bangalore" });
  let list = (await cust.expect(200, "GET", "/api/account/addresses")).addresses;
  assert.equal(list.length, 2);
  assert.ok(list.some((x) => x.city === "Bangalore"));
  const office = list.find((x) => x.label === "Office");
  await cust.expect(200, "DELETE", `/api/account/addresses/${office.id}`);
  list = (await cust.expect(200, "GET", "/api/account/addresses")).addresses;
  assert.equal(list.length, 1);
});

await step("customer: cart saved to the account and read back", async () => {
  const lines = [{ id: "vendor:e2e-line", slug: "vendor:e2e-line", href: "/products/e2e-line", name: "Test line", price: 100, qty: 2 }];
  const bad = await cust.call("PUT", "/api/account/cart", { lines: [{ ...lines[0], href: "https://evil.example" }] });
  assert.equal(bad.status, 400, "outside links refused");
  const guest = await client("guest").call("GET", "/api/account/cart");
  assert.equal(guest.status, 401, "guests have no saved cart");
  await cust.expect(200, "PUT", "/api/account/cart", { lines });
  const got = await cust.expect(200, "GET", "/api/account/cart");
  assert.equal(got.lines.length, 1);
  assert.equal(got.lines[0].qty, 2);
  await cust.expect(200, "PUT", "/api/account/cart", { lines: [] });
  assert.equal((await cust.expect(200, "GET", "/api/account/cart")).lines.length, 0);
});

await step("website: one press is one order, also for a guest; another way to pay frees the unpaid order first", async () => {
  // A shopper of their own, each request from a new address, so the other steps keep their share of the order limits.
  let from = 0;
  const address = () => ({ "x-forwarded-for": `${NET(1)}.${++from}` });
  const buyer = client("web-buyer");
  const { devCode } = await buyer.expect(200, "POST", "/api/account/code/send", { identifier: mobile(76) });
  await buyer.expect(200, "POST", "/api/account/code/verify", { identifier: mobile(76), code: devCode });
  const slug = "all-weather-body-cover";
  const row = async () => (await admin.expect(200, "GET", `/api/admin/products?q=${slug}`)).rows.find((r) => r.slug === slug);
  const was = await row();
  const setStock = async (stock) => {
    await admin.expect(200, "PUT", `/api/admin/products/${slug}`, { price: was.price, mrp: was.mrp, stock, status: "live" });
    await sleep(1100);
  };
  const code = `WEB${RUN}`;
  await admin.expect(201, "POST", "/api/admin/coupons", { code, title: "Once", kind: "flat", value: 50, minOrder: 1, perCustomer: 1, public: false });
  const who = { name: "Test Customer", mobile: mobile(76), address: "12 MG Road", city: "Bengaluru", state: "Karnataka", pincode: "560038" };
  const lines = [{ id: slug, qty: 1, install: false }];
  const once = () => ({ "idempotency-key": randomBytes(18).toString("base64url") });
  const raw = (c, method, path, body, headers) => c.call(method, path, body, { headers: { ...address(), ...headers } });
  const guest = client("web-guest");
  try {
    // The answer got lost and the button was pressed again: cash on delivery, five times at once.
    await setStock(10);
    const cash = once();
    const same = await Promise.all(Array.from({ length: 5 }, () => raw(buyer, "POST", "/api/orders", { customer: who, lines, paymentMethod: "cod" }, cash)));
    assert.ok(same.every((r) => r.status === 200 || r.status === 201), same.map((r) => r.text.slice(0, 100)).join(" | "));
    assert.equal(new Set(same.map((r) => r.json.order.number)).size, 1);
    assert.equal((await row()).stock, 9);
    // Paying online, window closed: the last piece and the coupon are still theirs, and nobody else's.
    await setStock(1);
    const first = once();
    const online = { customer: who, lines, paymentMethod: "online", couponCode: code };
    const opened = await raw(buyer, "POST", "/api/orders", online, first);
    assert.equal(opened.status, 201, opened.text.slice(0, 200));
    const again = await raw(buyer, "POST", "/api/orders", online, first);
    assert.equal(again.json.payment.razorpayOrderId, opened.json.payment.razorpayOrderId, "paying again reopens the same payment");
    const state = async (c, h) => (await raw(c, "POST", "/api/cart/check", { lines: [{ id: slug, qty: 1 }] }, h)).json.lines[0].state;
    assert.deepEqual([await state(buyer, first), await state(buyer), await state(guest)], ["ok", "sold_out", "sold_out"]);
    assert.equal((await raw(buyer, "POST", "/api/coupons/check", { code, lines }, first)).status, 200);
    const other = await raw(buyer, "DELETE", "/api/orders", undefined, first);
    assert.equal(other.json.order.status, "cancelled");
    await sleep(1100);
    const instead = await raw(buyer, "POST", "/api/orders", { ...online, paymentMethod: "cod" }, once());
    assert.equal(instead.status, 201, instead.text.slice(0, 200));
    // A guest: no cash on delivery, no more than a few pieces, and the key works for them too.
    await setStock(30);
    const gone = { ...who, mobile: mobile(77) };
    assert.equal((await raw(guest, "POST", "/api/orders", { customer: gone, lines, paymentMethod: "cod" }, once())).json.error, "sign_in_for_cod");
    assert.equal((await raw(guest, "POST", "/api/orders", { customer: gone, lines: [{ ...lines[0], qty: 6 }], paymentMethod: "online" }, once())).json.error, "guest_limit");
    const k = once();
    const g = await Promise.all([1, 2].map(() => raw(guest, "POST", "/api/orders", { customer: gone, lines, paymentMethod: "online" }, k)));
    const placed = g.find((r) => r.status === 201);
    assert.ok(placed && g.every((r) => r === placed || r.json.order?.number === placed.json.order.number || r.json.error === "in_progress"), g.map((r) => r.text.slice(0, 100)).join(" | "));
    assert.equal((await row()).stock, 29);
    assert.equal((await raw(buyer, "DELETE", "/api/orders", undefined, k)).json.order.status, "cancelled", "signed in since: the browser still has its key");
    assert.equal((await row()).stock, 30);
  } finally {
    await setStock(was.stock);
  }
});

await step("admin: an owner can be disabled while there is another way in", async () => {
  const { link } = await admin.expect(201, "POST", "/api/admin/team", { email: `own${RUN}@example.test`, name: "Second Owner", role: "owner" }).then((r) => ({ link: r.link ?? r.invite?.link }));
  assert.ok(link, "an invite link");
  const second = client("second-owner");
  await second.expect(200, "POST", "/api/admin/auth/invite", { token: new URL(link).searchParams.get("token"), name: "Second Owner", password: "a long test password 1", confirm: "a long test password 1" });
  const { link: l2 } = await admin.expect(201, "POST", "/api/admin/team", { email: `thr${RUN}@example.test`, name: "Third Owner", role: "owner" }).then((r) => ({ link: r.link ?? r.invite?.link }));
  await client("third-owner").expect(200, "POST", "/api/admin/auth/invite", { token: new URL(l2).searchParams.get("token"), name: "Third Owner", password: "a long test password 1", confirm: "a long test password 1" });
  const id = (await admin.expect(200, "GET", "/api/admin/team")).members.find((m) => m.email === `own${RUN}@example.test`).id;
  await admin.expect(200, "POST", `/api/admin/team/${id}`, { action: "role", role: "support" });
  await admin.expect(200, "POST", `/api/admin/team/${id}`, { action: "disable" });
});

await step("customer: a forgotten password: staff make a one-use link, only owner and support, and using it ends every session", async () => {
  const id = mobile(46);
  const me = client("forgot");
  await me.expect(201, "POST", "/api/account/password/sign-up", { name: "Forgot It", identifier: id, password: "first-pass-1" });
  const other = client("forgot-phone");
  await other.expect(200, "POST", "/api/account/password/sign-in", { identifier: id, password: "first-pass-1" });
  const cus = /\/admin\/customers\/(cus_[A-Za-z0-9_-]+)/.exec((await admin.call("GET", `/admin/customers?q=${id}`)).text)[1];
  const url = `/api/admin/customers/${cus}/password-link`;
  // Every role signs in for real: only the owner and support may.
  for (const [role, status] of [["manager", 403], ["operations", 403], ["catalog", 403], ["finance", 403], ["support", 201]]) {
    const { invite } = await admin.expect(201, "POST", "/api/admin/team", { email: `pw-${role}${RUN}@example.test`, name: `Pw ${role}`, role });
    const staff = client(`pw-${role}`);
    await staff.expect(200, "POST", "/api/admin/auth/invite", { token: new URL(invite.link).searchParams.get("token"), name: `Pw ${role}`, password: "a long test password 1", confirm: "a long test password 1" });
    assert.equal((await staff.call("POST", url, { checked: true })).status, status, role);
  }
  assert.equal((await admin.call("POST", url, {})).status, 400, "not without saying the person was checked");
  assert.equal((await admin.call("POST", "/api/admin/customers/cus_doesnotexist00/password-link", { checked: true })).status, 404);
  const make = async () => {
    const r = await admin.expect(201, "POST", url, { checked: true });
    assert.equal(r.minutes, 30);
    return new URL(r.link).hash.slice(1);
  };
  const first = await make();
  const second = await make();
  const use = (token, password, who = client("forgot-new")) => who.call("POST", "/api/account/password/link", { token, password });
  assert.equal((await use(first, "second-pass-2")).status, 410, "a newer link ends the older one");
  assert.equal((await use("x".repeat(43), "second-pass-2")).status, 410, "a made-up one");
  assert.equal((await use(second, "short")).status, 400, "the password rules hold, and don't use the link up");
  const back = client("forgot-back");
  assert.equal((await use(second, "second-pass-2", back)).status, 200);
  assert.equal((await back.expect(200, "GET", "/api/account/me")).customer?.name, "Forgot It", "signed in with it");
  assert.equal((await use(second, "third-pass-3")).status, 410, "works once");
  for (const old of [me, other]) assert.equal((await old.call("GET", "/api/account/addresses")).status, 401, "every other device is signed out");
  assert.equal((await client("forgot-old").call("POST", "/api/account/password/sign-in", { identifier: id, password: "first-pass-1" })).status, 401);
  await client("forgot-ok").expect(200, "POST", "/api/account/password/sign-in", { identifier: id, password: "second-pass-2" });
  const log = (await admin.call("GET", "/admin/audit")).text;
  assert.ok(log.includes("customer.password_link") && log.includes("customer.password_reset"), "both are in the audit log");
  assert.ok(!log.includes(second), "the link itself is not");
});

await step("customer: wishlist saved and read back", async () => {
  const item = { slug: "e2e-item", href: "/products/e2e-item", title: "E2E item", brandName: "Test", price: 100, mrp: 120, hasOptions: false, savedAt: Date.now() };
  await cust.expect(200, "PUT", "/api/account/wishlist", { items: [item] });
  const got = await cust.expect(200, "GET", "/api/account/wishlist");
  assert.equal(got.items.length, 1);
});

await step("payments: Razorpay config endpoint answers (enabled only with keys)", async () => {
  const c = await cust.expect(200, "GET", "/api/payments/razorpay/config");
  assert.equal(typeof c.enabled, "boolean");
  ctx.online = c.enabled;
});

/* --------------------------------------------------------------- seller */

await step("seller: sign-up names the shop, creates a draft account and signs in", async () => {
  const account = {
    storeName: `E2E Store ${RUN}`, fullName: "Test Seller", businessType: "Proprietorship", city: "Hyderabad", email: sellerEmail, mobile: sellerMobile, password: "testpass12345", acceptTerms: true,
  };
  const unnamed = await seller.call("POST", "/api/vendor/auth/signup", { ...account, storeName: "" });
  assert.equal(unnamed.status, 400, "a shop name is needed");
  const noCity = await seller.call("POST", "/api/vendor/auth/signup", { ...account, city: "" });
  assert.equal(noCity.status, 400, "the city is needed");
  const signup = await seller.expect(201, "POST", "/api/vendor/auth/signup", account);
  assert.equal(signup.next, "/vendor/onboarding", "on to KYC");
  const me = await seller.expect(200, "GET", "/api/vendor/me");
  ctx.vendorId = me.vendor.id;
  assert.equal(me.vendor.status, "draft");
  assert.equal(me.vendor.slug, `e2e-store-${RUN}`, "the shop has its address");
  assert.equal(me.vendor.city, "Hyderabad", "the city is saved");
  const taken = await client("name-thief").call("POST", "/api/vendor/auth/signup", { ...account, storeName: `e2e store ${RUN}`, email: `other${RUN}@example.test`, mobile: mobile(6) });
  assert.equal(taken.status, 409, "one shop per name");
  assert.ok(taken.json.fields?.storeName, "the message is on the shop name");
});

/* --------------------------------- an Offline Store: an account of its own, never on the website */

const shop = client("shop");
const tablet = client("shop-tablet");
const shopEmail = `shop${RUN}@example.test`;
const shopLogin = { identifier: shopEmail, password: "testpass12345", door: "store" };
const SHOP_SLUG = `walk-in-cars-${RUN}`;
const buy = (pay, qty = 1) => ({ lines: [{ id: ctx.shopProduct.id, qty }], customer: { name: "Walk In", mobile: mobile(5) }, pay });

await step("offline shop: registers, adds a product and sees it on its screen with no admin action", async () => {
  const signup = await shop.expect(201, "POST", "/api/vendor/auth/signup", {
    storeName: `Walk In Cars ${RUN}`, fullName: "Shop Owner", businessType: "Proprietorship", city: "Bengaluru", email: shopEmail, mobile: mobile(4), password: "testpass12345", acceptTerms: true, door: "store",
  });
  assert.equal(signup.next, "/vendor/dashboard");
  ctx.shopId = (await shop.expect(200, "GET", "/api/vendor/me")).vendor.id;
  const photo = await shop.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("product_image", PNG, "shop.png", "image/png") });
  const p = (await shop.expect(201, "POST", "/api/vendor/products", {
    content: {
      title: `Walk In Car Cover ${RUN}`, brand: "Walk In", department: "covers-guards", groupSlug: "exterior", partType: "aftermarket",
      hsn: "8708", gstRate: 18, warrantyMonths: 6, summary: "Shop only", highlights: [], specs: [], fitment: ["universal"], images: [photo.file.id],
    },
    commercial: { sku: `WALK-${RUN}`, mrp: 1200, price: 1000, stock: 5, lowStockAt: 1 },
    submit: true,
  })).product;
  ctx.shopProduct = p;
  assert.equal(p.status, "draft", "nothing is sent for website review before approval");
  const again = (await shop.expect(200, "PATCH", `/api/vendor/products/${p.id}`, { submit: true })).product;
  assert.equal(again.status, "draft", "nor by an edit");
  const bulk = await shop.expect(201, "POST", "/api/vendor/products/import", { products: [{ title: `Walk In Bulk Cover ${RUN}`, sku: `WALKB-${RUN}`, price: 500, mrp: 600, stock: 3, department: "covers-guards", group: "exterior", hsn: "8708", gstRate: 18, summary: "Bulk", images: [photo.file.id] }] });
  assert.deepEqual(bulk.summary, { submitted: 0, draft: 1, failed: 0 }, "nor by a bulk upload");
  assert.equal((await shop.call("POST", "/api/vendor/products/submit", {})).status, 403, "nor by submit-all");

  const signin = await tablet.expect(200, "POST", "/api/vendor/auth/signin", shopLogin);
  assert.equal(signin.next, "/vendor/dashboard");
  const screen = await tablet.call("GET", `/store/${SHOP_SLUG}`);
  assert.equal(screen.status, 200, "the screen opens");
  assert.ok(screen.text.includes(`Walk In Car Cover ${RUN}`), "with the product on it");
  assert.ok(!/verified seller/i.test(screen.text), "not called a verified seller before KYC");
  const live = await tablet.expect(200, "GET", "/api/vendor/store-screen/products");
  assert.equal(live.products.length, 2, "both products are on the screen");
  ctx.shopPhoto = photo.file.id;
  // The screen's pictures go through the image optimizer, which asks without the seller's cookies.
  assert.equal((await client("optimizer").call("GET", `/api/files/${photo.file.id}`)).status, 200, "the product's photo loads on the screen");
  const categories = await shop.call("GET", "/vendor/dashboard/store-screen/categories");
  assert.ok(categories.text.includes("New main category"), "the seller can set up the screen's categories");
  assert.notEqual((await cust.call("GET", `/store/${SHOP_SLUG}`)).status, 200, "only the shop's owner can open it");
});

await step("offline shop: the screen's lock keeps customers out of the dashboard", async () => {
  await tablet.expect(200, "POST", "/api/vendor/store-screen", { action: "lock" });
  assert.equal((await tablet.call("GET", "/api/vendor/products")).status, 423);
  for (const page of ["/vendor/dashboard", "/vendor/onboarding"]) {
    const r = await tablet.call("GET", page);
    assert.ok(!r.text.includes("Finish KYC"), `${page} stays closed while locked`);
  }
  assert.equal((await tablet.call("POST", "/api/vendor/store-screen", { action: "unlock", password: "not-the-password" })).status, 400);
});

await step("offline shop: takes payment at the counter only; the sale is handed over", async () => {
  const settings = (await shop.expect(200, "GET", "/api/vendor/store-settings")).settings;
  const put = { aiEnabled: settings.aiEnabled, bargainEnabled: settings.bargainEnabled, maxDiscountPct: settings.maxDiscountPct, maxDiscountRupees: settings.maxDiscountRupees, payOnScreen: true, payAtCounter: false, screenAddress: null, screenHours: null, screenOffer: null };
  await shop.expect(200, "PUT", "/api/vendor/store-settings", put);
  const onScreen = await tablet.call("POST", "/api/vendor/store-screen/checkout", buy("screen"));
  assert.equal(onScreen.status, 409, "no payment on the screen, whatever the settings say");
  assert.equal(onScreen.json.error, "pay_unavailable", onScreen.text.slice(0, 200));
  const sale = await tablet.expect(201, "POST", "/api/vendor/store-screen/checkout", buy("counter", 2));
  assert.equal(sale.order.total, 2000);
  const o = (await shop.expect(200, "GET", "/api/vendor/orders")).orders.find((x) => x.number === sale.order.number);
  assert.ok(o, "the order is on the seller's dashboard");
  const page = await shop.call("GET", `/vendor/dashboard/orders/${o.id}`);
  assert.equal(page.status, 200);
  assert.ok(!page.text.includes("000000"), "no placeholder address");
  const slip = await shop.call("GET", `/vendor/dashboard/orders/${o.id}/invoice`);
  assert.ok(slip.text.includes("Order receipt") && !/GST-exempt|not registered for GST/.test(slip.text), "a plain receipt: no GST claims before KYC");
  await shop.expect(200, "POST", `/api/vendor/orders/${o.id}/hand-over`);
  const done = (await shop.expect(200, "GET", "/api/vendor/orders")).orders.find((x) => x.id === o.id);
  assert.equal(done.status, "delivered");
  assert.equal((await shop.expect(200, "GET", "/api/vendor/products")).products.find((x) => x.id === ctx.shopProduct.id).stock, 3, "stock went down");
});

await step("two doors: each login works only on its own page, and says so only to somebody with the password", async () => {
  const wrong = await client("wrong-door").call("POST", "/api/vendor/auth/signin", { ...shopLogin, door: "seller" });
  assert.deepEqual([wrong.status, wrong.json.error], [409, "wrong_door"]);
  const guess = await client("wrong-door-guess").call("POST", "/api/vendor/auth/signin", { ...shopLogin, password: "not-the-password", door: "seller" });
  assert.equal(guess.status, 401, "a wrong password never tells which kind of account it is");
  const online = await client("wrong-door-online").call("POST", "/api/vendor/auth/signin", { identifier: sellerEmail, password: "testpass12345", door: "store" });
  assert.equal(online.json.error, "wrong_door");
  const page = await cust.call("GET", "/offline-store");
  assert.ok(page.text.includes("Offline Store account") && page.text.includes("Go to online seller sign in"));
  const seller = await cust.call("GET", "/vendor/auth");
  assert.ok(seller.text.includes("Online seller account") && seller.text.includes("Go to Offline Store login"));
  const old = await fetch(`${BASE}/vendor/offline-store`, { redirect: "manual" });
  assert.equal(old.headers.get("location")?.replace(BASE, ""), "/offline-store");
});

await step("offline shop: its panel has no KYC, website orders, payouts or bank", async () => {
  const page = await shop.call("GET", "/vendor/dashboard");
  assert.equal(page.status, 200);
  assert.ok(page.text.includes("Your shop screen") && page.text.includes("Open shop screen"));
  for (const hidden of ["KYC", "/vendor/dashboard/payments", "View my online store", "Commission rate", "Products live"]) {
    assert.ok(!page.text.includes(hidden), `"${hidden}" is not shown`);
  }
  const settings = await shop.call("GET", "/vendor/dashboard/settings");
  assert.ok(!settings.text.includes("Payout bank account"), "no bank details in settings");
  assert.notEqual((await shop.call("GET", "/vendor/dashboard/payments")).status, 200, "no payments page");
  assert.equal((await shop.call("GET", "/api/vendor/payouts")).status, 403);
  assert.equal((await shop.call("POST", "/api/vendor/settings/bank", { holderName: "Shop Owner", accountNumber: "998877665544", confirmAccountNumber: "998877665544", ifsc: "ICIC0004321" })).status, 403);
  for (const path of ["products", "products/new", "inventory", "pricing", "orders", "store-screen", "store-screen/categories", "salesman-ai", "support", "notifications"]) {
    assert.equal((await shop.call("GET", `/vendor/dashboard/${path}`)).status, 200, `${path} opens`);
  }
  assert.equal((await shop.call("GET", "/api/vendor/onboarding")).status, 403, "no seller application");
  assert.equal((await shop.call("POST", "/api/vendor/onboarding/submit")).status, 403);
  assert.equal((await admin.call("POST", `/api/admin/vendors/${ctx.shopId}/decision`, { action: "approve", commissionRate: 10, tier: "standard" })).status, 409, "nobody can put it on the website by approving it");
});

/**
 * Where the website shows a seller's car cover once it is live (checked below with an approved one). A shop
 * page itself carries only its first 24 products; the lists hold all of them.
 */
const WEBSITE_PAGES = ["/api/catalog/list?list=shop", "/api/catalog/list?list=department:covers-guards", "/search-index.json", "/sitemap.xml"];
const onWebsite = async (slug) => {
  const found = [];
  for (const url of WEBSITE_PAGES) if ((await cust.call("GET", url)).text.includes(slug)) found.push(url);
  return found;
};

await step("offline shop: its products never show on the website (shop, search, seller pages) and can't be ordered there", async () => {
  await sleep(1100);
  const { slug, id } = ctx.shopProduct;
  assert.deepEqual(await onWebsite(slug), [], "not in the shop, search or sitemap");
  assert.deepEqual(await onWebsite(`walk-in-bulk-cover-${RUN}`), [], "nor the bulk-uploaded one");
  assert.equal((await cust.call("GET", `/sellers/${SHOP_SLUG}`)).status, 404, "no seller page");
  assert.equal((await cust.call("GET", `/sellers/${SHOP_SLUG}/${slug}`)).status, 404, "no product page");
  const order = await cust.call("POST", "/api/orders", {
    customer: { name: "Test Customer", mobile: mobile(31), address: "12 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" },
    lines: [{ id: `vendor:${slug}`, qty: 1, install: false }], paymentMethod: "online",
  });
  assert.equal(order.status, 409, "can't be ordered on the website");
  const approve = await admin.call("POST", `/api/admin/vendor-products/${id}/decision`, { action: "approve" });
  assert.equal(approve.status, 409, "an admin can't put it live while the seller isn't approved");
});

await step("admin: lists offline-only shops; a freeze closes the screen and lifting it doesn't approve the seller", async () => {
  const list = await admin.expect(200, "GET", `/api/admin/vendors?status=offline&q=${shopEmail}`);
  const row = list.items.find((v) => v.id === ctx.shopId);
  assert.ok(row, "in the list of Offline Stores");
  assert.equal(row.screenProducts, 2);
  assert.ok(list.counts.offline >= 1, "counted");
  const page = await admin.call("GET", `/admin/vendors?status=offline&q=${shopEmail}`);
  assert.ok(page.text.includes("Offline Stores") && page.text.includes(`Walk In Cars ${RUN}`), "the admin page shows it");

  await admin.expect(200, "POST", `/api/admin/vendors/${ctx.shopId}/decision`, { action: "suspend", reason: "Checking a complaint about this shop." });
  assert.equal((await tablet.call("GET", "/api/vendor/store-screen/products")).status, 401, "the locked screen is signed out");
  assert.notEqual((await shop.call("GET", `/store/${SHOP_SLUG}`)).status, 200, "the screen is closed");
  assert.equal((await client("optimizer-frozen").call("GET", `/api/files/${ctx.shopPhoto}`)).status, 404, "its photos are no longer public");
  assert.equal((await shop.call("POST", "/api/vendor/store-screen/checkout", buy("counter"))).status, 403, "no sales");
  assert.equal((await shop.call("PATCH", `/api/vendor/products/${ctx.shopProduct.id}`, { submit: false })).status, 403, "no product changes");
  const without = await admin.expect(200, "GET", `/api/admin/vendors?status=offline&q=${shopEmail}`);
  assert.ok(!without.items.some((v) => v.id === ctx.shopId), "a frozen shop isn't listed as open");

  await admin.expect(200, "POST", `/api/admin/vendors/${ctx.shopId}/decision`, { action: "reinstate" });
  assert.equal((await shop.expect(200, "GET", "/api/vendor/me")).vendor.status, "draft", "back to where it was, not approved");
  assert.equal((await shop.call("GET", `/store/${SHOP_SLUG}`)).status, 200, "the screen opens again");
  assert.deepEqual(await onWebsite(ctx.shopProduct.slug), [], "still not on the website");
});

/* ------------------------------------------------------------------ KYC */

await step("seller: email and mobile verified by code", async () => {
  for (const [channel, target] of [["email", sellerEmail], ["mobile", sellerMobile]]) {
    const from = logLines();
    await seller.expect(200, "POST", "/api/vendor/auth/otp/send", { channel });
    const code = await codeFor(target, from);
    await seller.expect(200, "POST", "/api/vendor/auth/otp/verify", { channel, code });
  }
  const me = await seller.expect(200, "GET", "/api/vendor/me");
  assert.equal(me.vendor.emailVerified, true);
  assert.equal(me.vendor.mobileVerified, true);
});

await step("seller: onboarding steps saved (tax, store, shipping, bank)", async () => {
  await seller.expect(200, "PUT", "/api/vendor/onboarding/tax", { gstExempt: true, gstin: null, legalName: "Test Seller Traders", tradeName: null, pan: "ABCPE1234F", idType: "PAN", idLast4: "234F" });
  const logo = await seller.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("logo", PNG, "logo.png", "image/png") });
  await seller.expect(200, "PUT", "/api/vendor/onboarding/store", {
    storeName: `E2E Store ${RUN}`, slug: `e2e-store-${RUN}`, sellerType: "Retailer",
    description: "Seat covers and floor mats for popular cars, fitted in Bengaluru.", departments: ["interior"],
    brands: [{ name: "E2E Brand", authType: "Own brand" }], logoFileId: logo.file.id, bannerFileId: null,
  });
  await seller.expect(200, "PUT", "/api/vendor/onboarding/shipping", {
    pickup: { line1: "5 Udyog Vihar, Phase 4", line2: null, city: "Gurugram", state: "Haryana", pincode: "122015" },
    contactPhone: sellerMobile, handlingDays: 2, shipsTo: "pan_india", acceptsReturns: true, returnWindowDays: 7,
  });
  await seller.expect(200, "PUT", "/api/vendor/onboarding/bank", { holderName: "Test Seller", accountNumber: "123456789012", confirmAccountNumber: "123456789012", ifsc: "HDFC0001234" });
});

await step("seller: KYC documents uploaded and application submitted", async () => {
  const pan = await seller.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("doc_pan", PDF, "pan.pdf", "application/pdf") });
  const cheque = await seller.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("doc_cheque", PNG, "cheque.png", "image/png") });
  const bad = await seller.call("POST", "/api/vendor/files", undefined, { form: upload("doc_pan", Buffer.from("<script>"), "x.pdf", "application/pdf") });
  assert.equal(bad.status, 415, "non-PDF bytes refused");
  ctx.docIds = [pan.file.id, cheque.file.id];
  await seller.expect(200, "PUT", "/api/vendor/onboarding/documents", {
    files: [{ kind: "doc_pan", fileId: pan.file.id, name: "pan.pdf" }, { kind: "doc_cheque", fileId: cheque.file.id, name: "cheque.png" }],
    signatoryName: "Test Seller", acceptAgreement: true,
  });
  await seller.expect(200, "POST", "/api/vendor/onboarding/submit");
  const me = await seller.expect(200, "GET", "/api/vendor/me");
  assert.equal(me.vendor.status, "submitted");
});

await step("seller: can't sell on the website before the admin approves the account", async () => {
  const early = await seller.call("POST", "/api/vendor/products", { content: { title: `Too early ${RUN}` }, commercial: { sku: "EARLY-1", mrp: 100, price: 100, stock: 1, lowStockAt: 0 }, submit: true });
  assert.equal(early.status, 403, "the panel opens with the approval");
  const home = await seller.call("GET", "/vendor/dashboard");
  assert.ok(!home.text.includes("Add product"), "nor its pages");
  const store = await cust.call("GET", `/sellers/e2e-store-${RUN}`);
  assert.equal(store.status, 404, "store page not public before approval");
});

/* ---------------------------------------------------------------- admin */

await step("admin: application shows in the KYC queue with its documents", async () => {
  const q = await admin.expect(200, "GET", "/api/admin/vendors?status=queue");
  const row = (q.items ?? []).find((v) => v.id === ctx.vendorId);
  assert.ok(row, "new applicant listed in the queue");
  const d = await admin.expect(200, "GET", `/api/admin/vendors/${ctx.vendorId}`);
  const text = JSON.stringify(d);
  for (const id of ctx.docIds) assert.ok(text.includes(id), `document ${id} listed for the admin`);
  const file = await admin.call("GET", `/api/admin/files/${ctx.docIds[0]}`);
  assert.equal(file.status, 200, "admin can open the document");
  assert.ok(file.text.startsWith("%PDF"));
  const stranger = await client("stranger").call("GET", `/api/files/${ctx.docIds[0]}`);
  assert.notEqual(stranger.status, 200, "documents are not public");
});

await step("admin: declines with a reason; seller signs in, sees it, stays locked, re-uploads and resubmits", async () => {
  await admin.expect(200, "POST", `/api/admin/vendors/${ctx.vendorId}/decision`, { action: "start_review" });
  const noReason = await admin.call("POST", `/api/admin/vendors/${ctx.vendorId}/decision`, { action: "reject", reason: "" });
  assert.equal(noReason.status, 400, "a decline needs a reason");
  const reason = `PAN copy is unreadable (${RUN}). Please upload a clear scan.`;
  await admin.expect(200, "POST", `/api/admin/vendors/${ctx.vendorId}/decision`, { action: "reject", reason });
  // A fresh sign-in works for a declined seller and lands on the application to fix it.
  const again = client("seller-again");
  const signin = await again.expect(200, "POST", "/api/vendor/auth/signin", { identifier: sellerEmail, password: "testpass12345" });
  assert.equal(signin.next, "/vendor/onboarding", "declined seller is sent to the application");
  const me = await again.expect(200, "GET", "/api/vendor/me");
  assert.equal(me.vendor.status, "rejected");
  assert.equal(me.vendor.rejectionReason, reason, "seller sees the admin's reason");
  const locked = await again.call("POST", "/api/vendor/products", { content: {}, commercial: {}, submit: false });
  assert.equal(locked.status, 403, "products stay locked while declined");
  assert.match(locked.json.message, /declined/i);
  const notes = await again.expect(200, "GET", "/api/vendor/notifications");
  assert.ok(JSON.stringify(notes).includes("declined"), "seller is notified of the decline");
  // Re-upload a document and resubmit: back in the admin queue as submitted, reason cleared.
  const pan = await again.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("doc_pan", PDF, "pan-clear.pdf", "application/pdf") });
  await again.expect(200, "PUT", "/api/vendor/onboarding/documents", {
    files: [{ kind: "doc_pan", fileId: pan.file.id, name: "pan-clear.pdf" }, { kind: "doc_cheque", fileId: ctx.docIds[1], name: "cheque.png" }],
    signatoryName: "Test Seller", acceptAgreement: true,
  });
  await again.expect(200, "POST", "/api/vendor/onboarding/submit");
  const after = await again.expect(200, "GET", "/api/vendor/me");
  assert.equal(after.vendor.status, "submitted");
  assert.equal(after.vendor.rejectionReason, null, "old reason cleared on resubmit");
  const queue = await admin.expect(200, "GET", "/api/admin/vendors?status=queue");
  assert.ok(JSON.stringify(queue).includes(ctx.vendorId), "resubmitted seller is back in the approval queue");
});

await step("kyc: tax sent back, and the new answer needs a document: the documents open too", async () => {
  await admin.expect(200, "POST", `/api/admin/vendors/${ctx.vendorId}/decision`, { action: "start_review" });
  await admin.expect(200, "POST", `/api/admin/vendors/${ctx.vendorId}/decision`, { action: "request_changes", sections: ["tax"], note: "Check your GST registration." });
  const sent = async () => (await seller.expect(200, "GET", "/api/vendor/me")).vendor.changesRequested.sections;
  const tax = (gstin) => seller.expect(200, "PUT", "/api/vendor/onboarding/tax", { gstExempt: !gstin, gstin, legalName: "Test Seller Traders", tradeName: null, pan: gstin ? null : "ABCPE1234F", idType: "PAN", idLast4: "234F" });
  const files = [{ kind: "doc_pan", fileId: ctx.docIds[0], name: "pan.pdf" }, { kind: "doc_cheque", fileId: ctx.docIds[1], name: "cheque.png" }];
  const documents = (list) => seller.call("PUT", "/api/vendor/onboarding/documents", { files: list, signatoryName: "Test Seller", acceptAgreement: true });
  assert.equal((await documents(files)).status, 403, "only what was sent back can be changed");
  // The 15th character of a GSTIN is a checksum of the first 14.
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ", first = "29ABCPE1234F1Z";
  const sum = [...first].reduce((n, c, i) => { const p = chars.indexOf(c) * (i % 2 ? 2 : 1); return n + Math.floor(p / 36) + (p % 36); }, 0);
  await tax(first + chars[(36 - (sum % 36)) % 36]);
  assert.deepEqual(await sent(), ["tax", "documents"]);
  assert.equal((await seller.call("POST", "/api/vendor/onboarding/submit")).status, 400, "the GST certificate is missing");
  const gst = await seller.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("doc_gst", PDF, "gst.pdf", "application/pdf") });
  assert.equal((await documents([...files, { kind: "doc_gst", fileId: gst.file.id, name: "gst.pdf" }])).status, 200);
  await seller.expect(200, "POST", "/api/vendor/onboarding/submit");
});

await step("admin: start review and approve the seller", async () => {
  await admin.expect(200, "POST", `/api/admin/vendors/${ctx.vendorId}/decision`, { action: "start_review" });
  const from = logLines();
  const decision = await admin.expect(200, "POST", `/api/admin/vendors/${ctx.vendorId}/decision`, { action: "approve", commissionRate: 10, tier: "standard" });
  const me = await seller.expect(200, "GET", "/api/vendor/me");
  assert.equal(me.vendor.status, "approved");
  assert.ok(["sent", "dev"].includes(decision.email), `activation email: ${decision.email}`);
  const mail = readFileSync(LOG, "utf8").split("\n").slice(from).join("\n");
  assert.ok(mail.includes(`[mail:dev] to ${sellerEmail}: Your Riderzpro seller account is active`), "activation email to the seller");
  assert.ok(mail.includes("/vendor/auth"), "email has the sign-in link");
  const again = await admin.call("POST", `/api/admin/vendors/${ctx.vendorId}/decision`, { action: "approve", commissionRate: 10, tier: "standard" });
  assert.equal(again.status, 409, "can't approve twice (and no second email)");
});

await step("seller: product created, submitted, approved by admin, live", async () => {
  const photo = await seller.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("product_image", PNG, "p.png", "image/png") });
  const p = await seller.expect(201, "POST", "/api/vendor/products", {
    content: {
      title: `E2E Car Cover ${RUN}`, brand: "E2E Brand", department: "covers-guards", groupSlug: "exterior", partType: "aftermarket",
      hsn: "8708", gstRate: 18, warrantyMonths: 6, summary: "Test product", highlights: [], specs: [], fitment: ["universal"], images: [photo.file.id],
    },
    commercial: { sku: `E2E-${RUN}`, mrp: 2000, price: 1500, stock: 10, lowStockAt: 2 },
    submit: true,
  });
  ctx.product = p.product;
  await admin.expect(200, "POST", `/api/admin/vendor-products/${p.product.id}/decision`, { action: "approve" });
  const list = await seller.expect(200, "GET", "/api/vendor/products");
  assert.equal(list.products.find((x) => x.id === p.product.id)?.status, "live");
  // An online seller has no Offline Store: not in its panel, not by address, not through the screen's own calls.
  assert.ok(!(await seller.call("GET", "/vendor/dashboard")).text.includes("shop screen"));
  assert.notEqual((await seller.call("GET", `/store/e2e-store-${RUN}`)).status, 200);
  assert.equal((await seller.call("GET", "/api/vendor/store-screen/products")).status, 403);
  // The same pages that must never show an unapproved shop's products do show this one.
  await sleep(1100);
  assert.deepEqual(await onWebsite(p.product.slug), WEBSITE_PAGES, "an approved seller's live product is on every page checked");
});

await step("seller: submit-all sends complete drafts for review and lists what the others need", async () => {
  const photo = await seller.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("product_image", PNG, "sa.png", "image/png") });
  const good = (await seller.expect(201, "POST", "/api/vendor/products", {
    content: { title: `E2E Submit All ${RUN}`, brand: "E2E Brand", department: "covers-guards", groupSlug: "exterior", partType: "aftermarket", hsn: "8708", gstRate: 18, warrantyMonths: 6, summary: "Bulk submit", highlights: [], specs: [], fitment: ["universal"], images: [photo.file.id] },
    commercial: { sku: `E2ESA-${RUN}`, mrp: 1000, price: 900, stock: 2, lowStockAt: 0 },
  })).product;
  const half = (await seller.expect(201, "POST", "/api/vendor/products", { content: { title: `E2E Half Done ${RUN}` }, commercial: { sku: `E2ESB-${RUN}`, mrp: 100, price: 100, stock: 1, lowStockAt: 0 } })).product;
  const r = await seller.expect(200, "POST", "/api/vendor/products/submit", { ids: [good.id, half.id, ctx.product.id] });
  assert.deepEqual(r.submitted.map((p) => p.id), [good.id]);
  assert.equal(r.submitted[0].status, "pending_review");
  const why = Object.fromEntries(r.skipped.map((x) => [x.id, x.reason]));
  assert.match(why[half.id], /^Needs: /, "the incomplete draft says what it needs");
  assert.equal(why[ctx.product.id], "Already live.");
  await admin.expect(200, "POST", `/api/admin/vendor-products/${good.id}/decision`, { action: "reject", note: "Test only." });
  await seller.expect(200, "DELETE", `/api/vendor/products/${good.id}`);
  await seller.expect(200, "DELETE", `/api/vendor/products/${half.id}`);
});

await step("seller: bulk JSON catalogue goes to review; admin approves one, declines one; customers see only the approved", async () => {
  const photo = await seller.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("product_image", PNG, "bulk.png", "image/png") });
  const row = (n) => ({ title: `E2E Bulk Car Cover ${n} ${RUN}`, sku: `E2EB${n}-${RUN}`, price: 799, mrp: 999, stock: 4, department: "covers-guards", group: "exterior", hsn: "8708", gstRate: 18, summary: "Bulk test product", images: [photo.file.id] });
  const r = await seller.expect(201, "POST", "/api/vendor/products/import", { products: [row(1), row(2), { title: "No SKU or price" }] });
  assert.deepEqual(r.summary, { submitted: 2, draft: 0, failed: 1 }, JSON.stringify(r.results));
  const [a, b] = r.results.filter((x) => x.outcome === "submitted");
  const queue = await admin.expect(200, "GET", "/api/admin/vendor-products");
  for (const x of [a, b]) assert.ok(JSON.stringify(queue).includes(x.productId), "imported product waits in the review queue");
  const mine = (await seller.expect(200, "GET", "/api/vendor/products")).products;
  const slug = (id) => mine.find((p) => p.id === id).slug;
  const url = (id) => `/sellers/e2e-store-${RUN}/${slug(id)}`;
  assert.equal((await cust.call("GET", url(a.productId))).status, 404, "not public before review");
  await admin.expect(200, "POST", `/api/admin/vendor-products/${a.productId}/decision`, { action: "approve" });
  await admin.expect(200, "POST", `/api/admin/vendor-products/${b.productId}/decision`, { action: "reject", note: "Photo does not show the product." });
  assert.equal((await cust.call("GET", url(a.productId))).status, 200, "approved product is on the website");
  assert.equal((await cust.call("GET", url(b.productId))).status, 404, "declined product is not");
  const after = (await seller.expect(200, "GET", "/api/vendor/products")).products;
  assert.equal(after.find((p) => p.id === b.productId).rejectionReason, "Photo does not show the product.", "seller sees why");
});

await step("seller products: hidden until approved; edits to a live product wait for review", async () => {
  const photo = await seller.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("product_image", PNG, "p2.png", "image/png") });
  const content = {
    title: `E2E Car Cover Plus ${RUN}`, brand: "E2E Brand", department: "covers-guards", groupSlug: "exterior", partType: "aftermarket",
    hsn: "8708", gstRate: 18, warrantyMonths: 6, summary: "Test mat", highlights: [], specs: [], fitment: ["universal"], images: [photo.file.id],
  };
  const p = (await seller.expect(201, "POST", "/api/vendor/products", { content, commercial: { sku: `E2EM-${RUN}`, mrp: 1200, price: 999, stock: 5, lowStockAt: 1 }, submit: false })).product;
  const url = `/sellers/e2e-store-${RUN}/${p.slug}`;
  const order = (lines) => cust.call("POST", "/api/orders", { customer: { name: "Test Customer", mobile: mobile(30), address: "12 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" }, lines, paymentMethod: "online" });
  assert.equal((await cust.call("GET", url)).status, 404, "draft not public");
  await seller.expect(200, "PATCH", `/api/vendor/products/${p.id}`, { submit: true });
  assert.equal((await cust.call("GET", url)).status, 404, "waiting for review: not public");
  assert.ok(!(await cust.call("GET", "/api/catalog/list?list=shop")).text.includes(p.slug), "not in the shop");
  assert.equal((await order([{ id: `vendor:${p.slug}`, qty: 1, install: false }])).status, 409, "can't be ordered");
  const queue = await admin.expect(200, "GET", "/api/admin/vendor-products");
  assert.ok(JSON.stringify(queue).includes(p.id), "in the admin's product queue");
  await admin.expect(200, "POST", `/api/admin/vendor-products/${p.id}/decision`, { action: "approve" });
  const live = await cust.call("GET", url);
  assert.equal(live.status, 200, "public once approved");
  await seller.expect(200, "PATCH", `/api/vendor/products/${p.id}`, { content: { title: `E2E Car Cover Plus ${RUN} PRO MAX` } });
  const still = await cust.call("GET", url);
  assert.ok(!still.text.includes("PRO MAX"), "edited title waits for review");
  // The seller changes it again while the admin is looking at the first edit.
  const looked = async () => (await admin.expect(200, "GET", "/api/admin/vendor-products?state=revisions")).items.find((x) => x.id === p.id).stamp;
  const seen = await looked();
  await seller.expect(200, "PATCH", `/api/vendor/products/${p.id}`, { content: { title: `E2E Something Else ${RUN}` } });
  assert.equal((await admin.call("POST", `/api/admin/vendor-products/${p.id}/decision`, { action: "approve", seen })).json.error, "changed", "nobody approves an edit they didn't see");
  const { results } = await admin.expect(200, "POST", "/api/admin/vendor-products/bulk", { ids: [p.id], seen: { [p.id]: seen } });
  assert.equal(results[0].ok, false, "nor in bulk");
  await seller.expect(200, "PATCH", `/api/vendor/products/${p.id}`, { content: { title: `E2E Car Cover Plus ${RUN} PRO MAX` } });
  assert.equal(await looked(), seen, "the same content has the same mark");
  await admin.expect(200, "POST", `/api/admin/vendor-products/${p.id}/decision`, { action: "approve" });
  assert.ok((await cust.call("GET", url)).text.includes("PRO MAX"), "approved edit is live");
});

await step("seller listing with options: colour and car pickers, each option its own price, stock and cart line", async () => {
  const photo = await seller.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("product_image", PNG, "p4.png", "image/png") });
  const listing = `E2E Body Cover ${RUN}`;
  const content = (colour, car) => ({
    title: `${listing} ${colour} ${car}`, brand: "E2E Brand", department: "covers-guards", groupSlug: "exterior", partType: "aftermarket",
    hsn: "6307", gstRate: 18, warrantyMonths: 6, summary: "Test cover", highlights: [], specs: [], fitment: [car], images: [photo.file.id],
    variant: { listing, colour, car },
  });
  const make = async (colour, car, price, sku) =>
    (await seller.expect(201, "POST", "/api/vendor/products", { content: content(colour, car), commercial: { sku, mrp: 1999, price, stock: 4, lowStockAt: 1 }, submit: true })).product;
  const a = await make("Black", "creta", 1199, `E2EV-A-${RUN}`);
  const b = await make("Black", "swift", 1099, `E2EV-B-${RUN}`);
  const c = await make("Grey", "creta", 1299, `E2EV-C-${RUN}`);
  assert.equal(a.variant.family, `e2e-body-cover-${RUN}`, "the listing key comes from its name");

  // The same option twice, and a car option that doesn't fit its car, are refused.
  const twice = await seller.call("POST", "/api/vendor/products", { content: content("Black", "creta"), commercial: { sku: `E2EV-D-${RUN}`, mrp: 1999, price: 1199, stock: 1, lowStockAt: 0 }, submit: true });
  assert.equal(twice.status, 409, "a second Black / Creta is refused");
  assert.match(twice.json.message, /already this option/);
  const misfit = await seller.call("POST", "/api/vendor/products", { content: { ...content("Red", "creta"), fitment: ["universal"] }, commercial: { sku: `E2EV-E-${RUN}`, mrp: 1999, price: 1199, stock: 1, lowStockAt: 0 }, submit: true });
  assert.equal(misfit.status, 400, "an option for Creta must fit Creta");
  const empty = await seller.call("POST", "/api/vendor/products", { content: { ...content("Red", "creta"), variant: { listing } }, commercial: { sku: `E2EV-F-${RUN}`, mrp: 1999, price: 1199, stock: 1, lowStockAt: 0 }, submit: false });
  assert.equal(empty.status, 400, "an option needs a colour, size or car");

  for (const p of [a, b, c]) await admin.expect(200, "POST", `/api/admin/vendor-products/${p.id}/decision`, { action: "approve" });
  const store = `/sellers/e2e-store-${RUN}`;
  const page = (await cust.expect(200, "GET", `${store}/${a.slug}`));
  assert.ok(page.includes(`${store}/${b.slug}`), "the Swift choice links to the Black / Swift option");
  assert.ok(page.includes(`${store}/${c.slug}`), "the Grey choice links to the Grey / Creta option");
  assert.ok(page.includes("Car model") && page.includes("Colour"), "colour and car-model pickers on the page");
  assert.ok(/Creta/.test(page) && /Swift/.test(page), "car names on the picker");

  // The shop shows one card per listing and colour: Black (Creta + Swift) once, Grey once.
  const shop = await cust.expect(200, "GET", store);
  const cards = [a, b].filter((p) => shop.includes(`${store}/${p.slug}"`)).length;
  assert.equal(cards, 1, "one card for the Black options");
  assert.ok(shop.includes(`${store}/${c.slug}"`), "a card for the Grey option");

  // Each option is its own product in the cart, priced and stocked on its own.
  const checks = (await cust.expect(200, "POST", "/api/cart/check", { lines: [{ id: `vendor:${b.slug}`, qty: 4 }, { id: `vendor:${c.slug}`, qty: 5 }] })).lines;
  assert.deepEqual(checks.map((x) => x.state), ["ok", "short"], "Swift has 4; Grey asked for 5 of 4");
});

await step("seller: Excel/CSV sheet read for the preview; its rows, with options and car names, go to review", async () => {
  const photo = await seller.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("product_image", PNG, "sheet.png", "image/png") });
  const listing = `E2E Sheet Cover ${RUN}`;
  const csv = [
    "Title,SKU,Selling price (₹),MRP,Qty,Category,HSN,GST %,Description,Listing,Colour,Car model,Photos",
    `"${listing}, Black, Creta",E2ES-A-${RUN},"₹1,499",1999,5,Car covers,6307,18,Sheet test,${listing},Black,Hyundai Creta,sheet.png`,
    `${listing} Black Swift,E2ES-B-${RUN},1399,1999,2,Car covers,6307,18,Sheet test,${listing},Black,Maruti Swift,sheet.png`,
    `Already mine,E2EV-A-${RUN},100,,1,,,,,,,,`,
  ].join("\r\n");
  const form = new FormData();
  form.set("file", new Blob([csv], { type: "text/csv" }), "products.csv");
  const read = await seller.expect(200, "POST", "/api/vendor/products/import/sheet", undefined, { form });
  assert.equal(read.headers[2], "Selling price (₹)");
  assert.equal(read.rows.length, 3);
  assert.equal(read.rows[0].Title, `${listing}, Black, Creta`, "a quoted cell keeps its comma");
  assert.deepEqual(read.existingSkus, [`E2EV-A-${RUN}`], "an SKU the seller already has is flagged for the preview");
  const bad = new FormData();
  bad.set("file", new Blob(["x"], { type: "application/pdf" }), "products.pdf");
  assert.equal((await seller.call("POST", "/api/vendor/products/import/sheet", undefined, { form: bad })).status, 415, "only .xlsx or .csv");

  // What the page sends for the two good rows: cells as text, the folder photo as an uploaded id.
  const row = (r) => ({ title: r.Title, sku: r.SKU, price: "1499", mrp: r.MRP, stock: r.Qty, category: r.Category, hsn: r.HSN, gstRate: r["GST %"], description: r.Description, listing: r.Listing, colour: r.Colour, car: r["Car model"], images: [photo.file.id] });
  const res = await seller.expect(201, "POST", "/api/vendor/products/import", { products: read.rows.slice(0, 2).map(row), submit: true });
  assert.deepEqual(res.summary, { submitted: 2, draft: 0, failed: 0 }, JSON.stringify(res.results));
  const mine = (await seller.expect(200, "GET", "/api/vendor/products")).products;
  const [a, b] = res.results.map((x) => mine.find((p) => p.id === x.productId));
  assert.deepEqual([a.variant.car, b.variant.car], ["creta", "swift"], "car names become catalogue models");
  assert.deepEqual([a.fitment, b.fitment], [["creta"], ["swift"]], "each option fits its car");
  assert.equal(a.variant.family, b.variant.family, "both rows are options of one listing");

  // The same option again, from a later sheet, is refused for that row.
  const again = await seller.expect(201, "POST", "/api/vendor/products/import", { products: [{ ...row(read.rows[0]), sku: `E2ES-C-${RUN}` }], submit: true });
  assert.equal(again.summary.failed, 1, JSON.stringify(again.results));
  assert.match(again.results[0].message, /already this option/);
});

await step("owner's \"Covers only\" switch: a seller's floor mats are Coming soon until the owner allows all products", async () => {
  const photo = await seller.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("product_image", PNG, "p3.png", "image/png") });
  const content = {
    title: `E2E Floor Mats ${RUN}`, brand: "E2E Brand", department: "interior", groupSlug: "floor-mats", partType: "aftermarket",
    hsn: "5703", gstRate: 18, warrantyMonths: 6, summary: "Test mats", highlights: [], specs: [], fitment: ["universal"], images: [photo.file.id],
  };
  const p = (await seller.expect(201, "POST", "/api/vendor/products", { content, commercial: { sku: `E2EMAT-${RUN}`, mrp: 1500, price: 1299, stock: 3, lowStockAt: 1 }, submit: true })).product;
  await admin.expect(200, "POST", `/api/admin/vendor-products/${p.id}/decision`, { action: "approve" });
  const url = `/sellers/e2e-store-${RUN}/${p.slug}`;
  const line = { id: `vendor:${p.slug}`, qty: 1 };
  const check = async () => (await cust.expect(200, "POST", "/api/cart/check", { lines: [line] })).lines[0].state;
  // Its own shopper (own address for the per-visitor order limit), so the later steps keep theirs.
  const shopper = client("covers-only-shopper");
  const order = () => shopper.call("POST", "/api/orders", { customer: { name: "Test Customer", mobile: mobile(31), address: "12 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" }, lines: [{ ...line, install: false }], paymentMethod: "online" });
  const setSwitch = (coversOnly) => admin.expect(200, "PUT", "/api/admin/settings/seller-covers-only", { coversOnly });
  try {
    await setSwitch(true);
    assert.ok((await cust.call("GET", url)).text.includes("Coming soon"), "covers only: the page says Coming soon");
    assert.equal(await check(), "coming_soon", "covers only: the cart marks it");
    if (ctx.online) {
      const refused = await order();
      assert.equal(refused.status, 409, `covers only: can't be ordered (${refused.text.slice(0, 120)})`);
    }

    await setSwitch(false);
    await sleep(1100); // the switch is read again at most once a second
    assert.ok((await cust.call("GET", url)).text.includes("In stock"), "all products: the page says In stock");
    assert.equal(await check(), "ok", "all products: the cart is happy");
    if (ctx.online) assert.equal((await order()).status, 201, "all products: it can be ordered");
    assert.ok((await admin.expect(200, "GET", "/admin/vendor-products")).includes("All products"), "admin page shows the switch");
  } finally {
    await setSwitch(true);
    await sleep(1100);
  }
  assert.equal(await check(), "coming_soon", "switched back: Coming soon again");
});

await step("customer: order for the seller's product paid online and saved to the account", async () => {
  const addr = (await cust.expect(200, "GET", "/api/account/addresses")).addresses[0];
  const r = await placePaid(cust, {
    customer: { name: "Test Customer", mobile: custMobile, address: addr.address, city: addr.city, state: addr.state, pincode: addr.pincode },
    lines: [{ id: `vendor:${ctx.product.slug}`, qty: 2, install: false }],
  });
  ctx.orderNumber = r.order.number;
  assert.ok(r.order.total >= 3000, "server priced the order");
  const mine = await cust.expect(200, "GET", "/api/account/orders");
  assert.ok(JSON.stringify(mine).includes(ctx.orderNumber), "order is in the customer's account");
});

await step("payments: online payment refused cleanly without keys / starts with keys", async () => {
  const addr = (await cust.expect(200, "GET", "/api/account/addresses")).addresses[0];
  const r = await cust.call("POST", "/api/orders", {
    customer: { name: "Test Customer", mobile: custMobile, address: addr.address, city: addr.city, state: addr.state, pincode: addr.pincode },
    lines: [{ id: `vendor:${ctx.product.slug}`, qty: 1, install: false }],
    paymentMethod: "online",
  });
  if (ctx.online) assert.equal(r.status, 201);
  else assert.equal(r.status, 409, `got ${r.status} ${r.text.slice(0, 200)}`);
});

await step("seller: sees the order and moves it accepted → packed → shipped → delivered", async () => {
  const list = await seller.expect(200, "GET", "/api/vendor/orders");
  const o = (list.orders ?? []).find((x) => JSON.stringify(x).includes(ctx.orderNumber));
  assert.ok(o, "order in seller's list");
  ctx.vendorOrderId = o.id;
  const sellerPage = `/vendor/dashboard/orders/${o.id}/invoice`;
  const custPage = `/account/orders/${ctx.orderNumber}/invoice?part=${o.id}`;
  const BILL_NO = /S[0-9A-Z]{2,3}\/\d\d-\d\d\/\d{5}/;
  const early = shown((await seller.call("GET", sellerPage)).text);
  assert.ok(early.includes("The bill is made when you accept the order") && !BILL_NO.test(early), "no bill before the seller accepts");
  await seller.expect(200, "POST", `/api/vendor/orders/${o.id}/status`, { to: "accepted" });
  const bill = shown((await seller.call("GET", sellerPage)).text);
  const billNo = bill.match(BILL_NO)?.[0];
  assert.ok(billNo && bill.includes("Tax invoice") && bill.includes("Packing slip"), "the seller has the bill once it accepts");
  assert.equal((await shop.call("GET", sellerPage)).status, 404, "not another seller");
  const refused = async (when) => {
    const page = shown((await cust.call("GET", custPage)).text);
    assert.ok(page.includes("Your bill will be here once your order is delivered") && !page.includes(billNo), `no bill for the customer while ${when}`);
    assert.ok(!(await cust.call("GET", `/account/orders/${ctx.orderNumber}`)).text.includes("View bill"));
  };
  await refused("accepted");
  await seller.expect(200, "POST", `/api/vendor/orders/${o.id}/status`, { to: "packed" });
  await seller.expect(200, "POST", `/api/vendor/orders/${o.id}/status`, { to: "shipped", courier: "Delhivery", trackingNumber: "DLV12345" });
  await refused("shipped");
  await seller.expect(200, "POST", `/api/vendor/orders/${o.id}/status`, { to: "delivered" });
  assert.ok(shown((await cust.call("GET", custPage)).text).includes(billNo), "the same bill once delivered");
  assert.ok((await cust.call("GET", `/account/orders/${ctx.orderNumber}`)).text.includes("View bill"));
  const stranger = client("bill-stranger");
  await stranger.expect(201, "POST", "/api/account/password/sign-up", { name: "Bill Stranger", identifier: mobile(48), password: "not-my-bill-1" });
  for (const url of [custPage, `/account/orders/${ctx.orderNumber}/invoice`]) assert.equal((await stranger.call("GET", url)).status, 404, "not another customer");
  assert.equal((await client("nobody-at-all").call("GET", custPage)).status, 307, "signed out: to the sign-in page");
});

await step("seller: dashboard stats count the sale", async () => {
  const ov = (await seller.expect(200, "GET", "/api/vendor/overview")).overview;
  assert.ok(JSON.stringify(ov.kpis).includes("3000") || JSON.stringify(ov).includes(ctx.orderNumber), JSON.stringify(ov.kpis).slice(0, 300));
});

await step("admin: reports for all sellers and for one seller (dropdown)", async () => {
  const all = await admin.expect(200, "GET", "/api/admin/reports/sellers");
  const mine = all.sellers.find((s) => s.id === ctx.vendorId);
  assert.ok(mine, "seller in the all-sellers table");
  assert.equal(mine.orders, 1);
  assert.equal(mine.gross, 3000);
  const one = await admin.expect(200, "GET", `/api/admin/reports/sellers?vendor=${ctx.vendorId}`);
  assert.equal(one.sellers.length, 1);
  assert.equal(one.summary.gross, 3000);
  assert.equal(one.summary.delivered, 3000);
  assert.equal(one.daily.length, 1);
  const page = await admin.call("GET", `/admin/reports?vendor=${ctx.vendorId}`);
  assert.equal(page.status, 200);
  assert.ok(page.text.includes(`E2E Store ${RUN}`), "reports page shows the chosen seller");
  // An online order nobody paid is no sale.
  const figures = async () => [...(await admin.call("GET", "/admin/reports")).text.replace(/<script[\s\S]*?<\/script>/g, "").matchAll(/₹[\d,]+/g)].map((m) => m[0]);
  const before = await figures();
  assert.ok(before.length > 3, "the report shows amounts");
  const unpaid = client("report-unpaid");
  const { order } = await unpaid.expect(201, "POST", "/api/orders", {
    customer: { name: "Never Pays", mobile: mobile(47), address: "12 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" },
    lines: [{ id: "all-weather-body-cover", qty: 1, install: false }], paymentMethod: "online",
  }, { headers: { "x-forwarded-for": "10.9.8.6" } });
  assert.ok(order.number);
  assert.deepEqual(await figures(), before);
});

/* ------------------------------------------------------- freeze and reply */

await step("admin: freezes the seller with a message", async () => {
  await admin.expect(200, "POST", `/api/admin/vendors/${ctx.vendorId}/decision`, { action: "suspend", reason: "Frozen for checks: please send your latest GST return." });
  const me = await seller.expect(200, "GET", "/api/vendor/me");
  assert.equal(me.vendor.status, "suspended");
});

await step("seller: frozen account is locked and shows the admin's message", async () => {
  const hold = await seller.expect(200, "GET", "/api/vendor/hold");
  assert.ok(hold.messages.some((m) => m.from === "admin" && m.body.includes("latest GST return")));
  const blocked = await seller.call("POST", "/api/vendor/products", { content: {}, commercial: {}, submit: false });
  assert.equal(blocked.status, 403, "frozen seller cannot change products");
  const page = await seller.call("GET", "/vendor/dashboard");
  assert.equal(page.status, 200);
  assert.ok(page.text.includes("latest GST return"), "dashboard shows the freeze message");
});

await step("seller: replies with a supporting document", async () => {
  const doc = await seller.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("doc_hold_reply", PDF, "gst-return.pdf", "application/pdf") });
  ctx.replyDoc = doc.file.id;
  await seller.expect(201, "POST", "/api/vendor/hold", { body: "Attached is our GST return for October.", fileIds: [doc.file.id] });
  const hold = await seller.expect(200, "GET", "/api/vendor/hold");
  assert.ok(hold.messages.some((m) => m.from === "vendor" && m.files.some((f) => f.id === doc.file.id)));
});

await step("admin: reads the reply and opens the document, answers, lifts the freeze", async () => {
  const d = await admin.expect(200, "GET", `/api/admin/vendors/${ctx.vendorId}/hold`);
  assert.ok(d.messages.some((m) => m.from === "vendor" && m.body.includes("GST return for October")));
  const f = await admin.call("GET", `/api/admin/files/${ctx.replyDoc}`);
  assert.equal(f.status, 200);
  await admin.expect(201, "POST", `/api/admin/vendors/${ctx.vendorId}/hold`, { body: "Thanks, checked. Unfreezing now." });
  const page = await admin.call("GET", `/admin/vendors/${ctx.vendorId}`);
  assert.ok(page.text.includes("GST return for October"), "admin seller page shows the reply");
  await admin.expect(200, "POST", `/api/admin/vendors/${ctx.vendorId}/decision`, { action: "reinstate" });
  const me = await seller.expect(200, "GET", "/api/vendor/me");
  assert.equal(me.vendor.status, "approved");
  const hold = await seller.expect(200, "GET", "/api/vendor/hold");
  assert.ok(hold.messages.some((m) => m.from === "admin" && m.body.includes("Unfreezing")));
});

/* ------------------------------------------------- support, coupons, money */

await step("customer: help ticket saved, admin replies, customer sees the reply", async () => {
  const t = await cust.expect(201, "POST", "/api/support/tickets", { name: "Test Customer", mobile: custMobile, orderNumber: ctx.orderNumber, topic: "order", body: "When will my seat covers arrive? Thanks." });
  const id = t.ticket.id;
  await admin.expect(200, "POST", `/api/admin/customer-tickets/${id}`, { action: "reply", reply: "Your parcel ships tomorrow from Gurugram." });
  const page = await cust.call("GET", "/account/help");
  assert.ok(page.text.includes("Your parcel ships tomorrow"), "customer's help page shows the reply");
});

await step("seller: support ticket saved, admin replies, seller sees the reply", async () => {
  const t = await seller.expect(201, "POST", "/api/vendor/support", { subject: "Payout timing", body: "When is my first payout made after delivery?" });
  const id = t.ticket.id;
  const inbox = await admin.expect(200, "GET", "/api/admin/support");
  assert.ok(JSON.stringify(inbox).includes(id), "ticket in the admin inbox");
  await admin.expect(200, "POST", `/api/admin/support/${id}`, { action: "reply", reply: "Payouts go out every Monday for delivered orders." });
  const mine = await seller.expect(200, "GET", "/api/vendor/support");
  assert.ok(mine.tickets.some((x) => x.id === id && JSON.stringify(x).includes("every Monday")));
});

await step("cash on delivery: refused to guests; order placed without payment, in the account, Admin and the seller's orders; limit kept", async () => {
  // Its own shopper (own address and mobile), so the other order tests keep their rate-limit room.
  const buyer = client("cod-buyer");
  const codMobile = mobile(41);
  const guest = await client("cod-guest").call("POST", "/api/orders", {
    customer: { name: "Guest", mobile: mobile(42), address: "12 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" },
    lines: [{ id: "all-weather-body-cover", qty: 1, install: false }], paymentMethod: "cod",
  });
  assert.equal(guest.status, 401, "no cash on delivery without signing in");
  assert.equal(guest.json.error, "sign_in_for_cod");
  const from = logLines();
  await buyer.expect(200, "POST", "/api/account/code/send", { identifier: codMobile });
  await buyer.expect(200, "POST", "/api/account/code/verify", { identifier: codMobile, code: await codeFor(codMobile, from) });
  const cfg = await buyer.expect(200, "GET", "/api/payments/razorpay/config");
  assert.equal(cfg.cod, true, "COD is on by default");
  const who = { name: "Cod Buyer", mobile: codMobile, address: "12 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" };
  const big = await buyer.call("POST", "/api/orders", { customer: who, lines: [{ id: "all-weather-body-cover", qty: 20, install: false }], paymentMethod: "cod" });
  assert.equal(big.status, 409, `over the COD limit: ${big.text.slice(0, 200)}`);
  assert.equal(big.json.error, "cod_limit");
  const r = await buyer.expect(201, "POST", "/api/orders", {
    customer: who, lines: [{ id: "all-weather-body-cover", qty: 1, install: false }, { id: `vendor:${ctx.product.slug}`, qty: 1, install: false }], paymentMethod: "cod",
  });
  assert.equal(r.payment, null, "no payment step");
  const number = r.order.number;
  // The customer's order list and the order page.
  const mine = await buyer.expect(200, "GET", "/api/account/orders");
  assert.ok(JSON.stringify(mine).includes(number), "in the customer's orders");
  const page = await buyer.expect(200, "GET", `/account/orders/${number}`);
  assert.ok(page.includes("Cash on delivery"), "the order page says cash on delivery");
  // Admin: listed, and confirming it by hand is allowed (no payment to wait for).
  const list = await admin.expect(200, "GET", `/api/admin/orders?q=${number}`);
  const o = (list.orders ?? list.items ?? []).find((x) => x.number === number);
  assert.ok(o, "in the admin order list");
  assert.equal(o.paymentMethod, "cod");
  await admin.expect(200, "POST", `/api/admin/orders/${o.id}/order-status`, { to: "confirmed" });
  // The seller sees their part straight away.
  const part = (await seller.expect(200, "GET", "/api/vendor/orders")).orders.find((x) => JSON.stringify(x).includes(number));
  assert.ok(part, "the seller's part is in their orders without waiting for a payment");
  // Clean up: cancel it, stock goes back.
  await admin.expect(200, "POST", `/api/admin/orders/${part.id}/status`, { to: "cancelled", reason: "Test order" });
  await admin.expect(200, "POST", `/api/admin/orders/${o.id}/order-status`, { to: "cancelled" });
  assert.equal((await buyer.expect(200, "GET", `/api/account/orders/${number}`)).order.status, "cancelled");
});

await step("upi: scan, pay, send the screenshot; only the team's approval confirms it, and then the sellers see the screenshot", async () => {
  const buyer = client("upi-buyer");
  const other = client("upi-other");
  const signUp = (c, n) => c.expect(201, "POST", "/api/account/password/sign-up", { name: "Upi Buyer", identifier: mobile(n), password: "scan-and-pay-1" });
  await signUp(buyer, 71);
  await signUp(other, 72);
  assert.equal((await buyer.expect(200, "GET", "/api/payments/razorpay/config")).upi, true);
  const who = { name: "Upi Buyer", mobile: mobile(71), address: "15 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" };
  const lines = [{ id: "all-weather-body-cover", qty: 1, install: false }, { id: `vendor:${ctx.product.slug}`, qty: 1, install: false }];
  assert.equal((await client("upi-guest").call("POST", "/api/orders", { customer: who, lines, paymentMethod: "upi" })).json.error, "sign_in_for_upi");
  const r = await buyer.expect(201, "POST", "/api/orders", { customer: who, lines, paymentMethod: "upi" });
  assert.deepEqual([r.payment, r.upi, r.paid], [null, true, false]);
  const { number, total } = r.order;
  const at = `/api/account/orders/${number}/upi`;

  const pay = shown((await buyer.expect(200, "GET", `/account/orders/${number}`)));
  assert.ok(pay.includes("INDUS ENTERPRISES") && pay.includes(`₹${total.toLocaleString("en-IN")}`), "the order page shows whom to pay and how much");
  const qr = await fetch(`${BASE}${at}`, { headers: { cookie: [...buyer.jar].map(([k, v]) => `${k}=${v}`).join("; ") } });
  assert.deepEqual([qr.status, qr.headers.get("content-type")], [200, "image/png"]);
  assert.deepEqual([(await other.call("GET", at)).status, (await client("nobody").call("GET", at)).status], [404, 401], "nobody else's code");

  const shot = (extra = {}, bytes = PNG, type = "image/png") => {
    const f = new FormData();
    f.set("file", new Blob([bytes], { type }), "paid.png");
    for (const [k, v] of Object.entries(extra)) f.set(k, v);
    return { form: f };
  };
  assert.equal((await buyer.call("POST", at, undefined, shot({}, PDF))).status, 415, "a picture only");
  assert.equal((await buyer.call("POST", at, undefined, shot({ reference: "12" }))).status, 400);
  assert.equal((await other.call("POST", at, undefined, shot())).status, 404);
  const sent = await buyer.expect(201, "POST", at, undefined, shot({ reference: "4123 5678 9012" }));
  assert.equal(sent.upi.status, "submitted");
  assert.equal((await buyer.call("POST", at, undefined, shot())).status, 409);

  const find = async () => (await admin.expect(200, "GET", `/api/admin/orders?q=${number}`)).orders[0];
  const o = await find();
  assert.deepEqual([o.status, o.paymentStatus, o.upi], ["placed", "pending", "submitted"]);
  const inbox = async () => (await seller.expect(200, "GET", "/api/vendor/orders")).orders.find((x) => x.number === number);
  assert.equal(await inbox(), undefined, "not among the seller's orders to work on before it is approved");
  const ordersPage = async () => shown(await seller.expect(200, "GET", "/vendor/dashboard/orders"));
  const waiting = await ordersPage();
  assert.ok(waiting.includes("Waiting for payment confirmation") && waiting.includes(number), "but the seller sees that it is waiting");
  assert.ok(!waiting.includes(who.address) && !waiting.includes(who.mobile), "without the address or the phone number");
  assert.ok(!waiting.includes("Approve in Admin"), "approving is Riderzpro's");
  assert.equal((await admin.call("POST", `/api/admin/orders/${o.id}/order-status`, { to: "confirmed" })).status, 409, "not by hand");
  assert.ok(shown(await admin.expect(200, "GET", "/admin/orders?upi=1")).includes(number), "listed under payments to check");
  const card = await admin.expect(200, "GET", `/admin/orders/${o.id}`);
  assert.ok(shown(card).includes("Check this UPI payment") && shown(card).includes("412356789012"));
  const proofId = card.match(/upf_[A-Za-z0-9_-]{22}/)[0];
  const file = card.match(/\/api\/payment-proofs\/fil_[A-Za-z0-9_-]+/)[0];
  const see = async (c) => (await c.call("GET", file)).status;
  // Who may NOT open it can't be asked here: without ADMIN_USER, development lets everybody in as the owner.
  assert.deepEqual([await see(buyer), await see(admin)], [200, 200]);
  assert.equal((await seller.call("GET", file.replace("payment-proofs", "files"))).status, 404, "not through the public file address");

  const decide = (body) => admin.call("POST", `/api/admin/orders/${o.id}/upi`, { proofId, ...body });
  assert.equal((await decide({ approve: true })).status, 200);
  assert.equal((await decide({ approve: true })).status, 409, "once");
  assert.deepEqual([(await find()).status, (await find()).paymentStatus], ["confirmed", "paid"]);
  const part = await inbox();
  assert.equal(part.upi.reference, "412356789012");
  assert.ok(!(await ordersPage()).includes("Waiting for payment confirmation"), "approved: no longer waiting");
  assert.equal(part.upi.imageUrl, file);
  assert.equal(await see(seller), 200, "the seller of the order may see it now");
  assert.ok(shown(await seller.expect(200, "GET", `/vendor/dashboard/orders/${part.id}`)).includes("Paid by UPI"));
  assert.ok(shown(await buyer.expect(200, "GET", `/account/orders/${number}`)).includes("Paid by UPI on"));

  // Clean up: cancel it, stock goes back, and the refund is recorded by hand.
  await admin.expect(200, "POST", `/api/admin/orders/${part.id}/status`, { to: "cancelled", reason: "Test order" });
  await admin.expect(200, "POST", `/api/admin/orders/${o.id}/order-status`, { to: "cancelled" });
  assert.equal((await admin.expect(200, "POST", `/api/admin/orders/${o.id}/refund`, { amount: null, reason: "Sent back by UPI" })).refund.status, "processed");
  assert.equal((await find()).paymentStatus, "refunded");

  // Deleted: gone for the team, the seller and the customer, with its screenshot.
  assert.equal((await admin.call("DELETE", `/api/admin/orders/${o.id}`, {})).status, 400, "it has to be confirmed");
  assert.ok((await admin.expect(200, "GET", `/admin/orders/${o.id}`)).includes("Are you sure you want to delete this order?"));
  assert.equal((await admin.expect(200, "DELETE", `/api/admin/orders/${o.id}`, { confirm: "DELETE" })).deleted.number, number);
  assert.equal(await find(), undefined);
  assert.equal(await inbox(), undefined);
  assert.ok(!JSON.stringify(await buyer.expect(200, "GET", "/api/account/orders")).includes(number));
  assert.equal(await see(admin), 404, "the screenshot is gone");
  assert.equal((await admin.call("DELETE", `/api/admin/orders/${o.id}`, { confirm: "DELETE" })).status, 404);
  assert.equal((await admin.call("GET", `/admin/orders/${o.id}`)).status, 404);
});

await step("deleting a new order puts its stock back and clears the seller's notice", async () => {
  const buyer = client("delete-buyer");
  await buyer.expect(201, "POST", "/api/account/password/sign-up", { name: "Delete Buyer", identifier: mobile(73), password: "take-it-away-1" });
  const who = { name: "Delete Buyer", mobile: mobile(73), address: "15 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" };
  const stock = async () => [
    (await seller.expect(200, "GET", "/api/vendor/products")).products.find((p) => p.id === ctx.product.id).stock,
    (await admin.expect(200, "GET", "/api/admin/products?q=all-weather-body-cover")).rows.find((r) => r.slug === "all-weather-body-cover").stock,
  ];
  const before = await stock();
  const { order } = await buyer.expect(201, "POST", "/api/orders", { customer: who, lines: [{ id: "all-weather-body-cover", qty: 1, install: false }, { id: `vendor:${ctx.product.slug}`, qty: 1, install: false }], paymentMethod: "cod" });
  assert.deepEqual(await stock(), before.map((n) => (n === null ? null : n - 1)));
  const o = (await admin.expect(200, "GET", `/api/admin/orders?q=${order.number}`)).orders[0];
  const notices = async () => JSON.stringify(await seller.expect(200, "GET", "/api/vendor/notifications")).includes(order.number);
  assert.equal(await notices(), true);
  await admin.expect(200, "DELETE", `/api/admin/orders/${o.id}`, { confirm: "DELETE" });
  assert.deepEqual(await stock(), before);
  assert.equal(await notices(), false);
  assert.ok(!(await seller.expect(200, "GET", "/vendor/dashboard/orders")).includes(order.number));
  assert.ok(!(await admin.expect(200, "GET", "/admin/orders")).includes(order.number));
  assert.ok((await admin.expect(200, "GET", "/admin/audit")).includes("order.delete"), "who deleted it is on record");
});

await step("cash on delivery: the seller is told what to collect; delivering it completes and pays the order; an old total is refused", async () => {
  const buyer = client("cod-collect");
  const who = { name: "Cod Collect", mobile: mobile(43), address: "14 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" };
  await buyer.expect(201, "POST", "/api/account/password/sign-up", { name: who.name, identifier: who.mobile, password: "collect-cash-1" });
  const lines = [{ id: `vendor:${ctx.product.slug}`, qty: 1, install: false }];
  const check = (await buyer.expect(200, "POST", "/api/cart/check", { lines: lines.map(({ id, qty }) => ({ id, qty })) })).lines[0];
  assert.ok(check.price > 0, "the cart check brings today's price");
  const total = check.price + (check.price >= 2000 ? 0 : 149);
  const stale = await buyer.call("POST", "/api/orders", { customer: who, lines, paymentMethod: "cod", expectedTotal: total - 1 });
  assert.equal(stale.status, 409, "a page showing another total is refused");
  assert.equal(stale.json.error, "price_changed");
  const r = await buyer.expect(201, "POST", "/api/orders", { customer: who, lines, paymentMethod: "cod", expectedTotal: total });
  assert.equal(r.order.total, total);
  const part = (await seller.expect(200, "GET", "/api/vendor/orders")).orders.find((x) => x.number === r.order.number);
  assert.equal(part.cod, true, "marked cash on delivery in the seller's list");
  const detail = (await seller.expect(200, "GET", `/api/vendor/orders/${part.id}`)).order;
  assert.equal(detail.codCollect, total, "the parcel collects the items and the delivery charge");
  await seller.expect(200, "POST", `/api/vendor/orders/${part.id}/status`, { to: "accepted" });
  assert.ok((await seller.call("GET", `/vendor/dashboard/orders/${part.id}/invoice`)).text.includes("Cash on delivery: collect"), "printed on the packing slip");
  for (const body of [{ to: "packed" }, { to: "shipped", courier: "Delhivery", trackingNumber: `COD${RUN}` }, { to: "delivered" }]) {
    await seller.expect(200, "POST", `/api/vendor/orders/${part.id}/status`, body);
  }
  const o = (await admin.expect(200, "GET", `/api/admin/orders?q=${r.order.number}`)).orders[0];
  assert.equal(o.status, "completed");
  assert.equal(o.paymentStatus, "paid", "collected at the door, so the order is paid");
});

await step("customer: password account without a code; wrong password refused; proving the number takes the account over", async () => {
  const id = mobile(44);
  const squatter = client("pw-first");
  await squatter.expect(201, "POST", "/api/account/password/sign-up", { name: "Pw First", identifier: id, password: "first-pass-1" });
  const me = (await squatter.expect(200, "GET", "/api/account/me")).customer;
  assert.equal(me.mobileVerified, false);
  assert.equal(me.hasPassword, true);
  assert.equal((await client("pw-dup").call("POST", "/api/account/password/sign-up", { name: "Dup", identifier: id, password: "other-pass-1" })).status, 409, "one account per number");
  assert.equal((await client("pw-weak").call("POST", "/api/account/password/sign-up", { name: "Weak", identifier: mobile(45), password: "short" })).status, 400);
  const second = client("pw-second");
  assert.equal((await second.call("POST", "/api/account/password/sign-in", { identifier: id, password: "wrong-pass-1" })).status, 401);
  await second.expect(200, "POST", "/api/account/password/sign-in", { identifier: id, password: "first-pass-1" });
  // The number's real owner proves it with a code: earlier sessions and the old password stop working.
  const owner = client("pw-owner");
  const from = logLines();
  await owner.expect(200, "POST", "/api/account/code/send", { identifier: id });
  await owner.expect(200, "POST", "/api/account/code/verify", { identifier: id, code: await codeFor(id, from) });
  assert.equal((await squatter.expect(200, "GET", "/api/account/me")).customer, null, "the first session is signed out");
  assert.equal((await second.call("POST", "/api/account/password/sign-in", { identifier: id, password: "first-pass-1" })).status, 401, "the old password is gone");
  await owner.expect(200, "PUT", "/api/account/password", { next: "owner-pass-1" });
  await client("pw-third").expect(200, "POST", "/api/account/password/sign-in", { identifier: id, password: "owner-pass-1" });
  assert.equal((await owner.call("PUT", "/api/account/password", { current: "nope", next: "owner-pass-2" })).status, 400, "changing it needs the current one");
});

await step("google sign-in: the website's button, there and back; redirects stay on the site's own address", async () => {
  const who = client("google-web");
  assert.ok((await who.call("GET", "/account/sign-in")).text.includes("Continue with Google"), "the button shows once the keys are set");
  const go = async (path) => {
    const r = await fetch(BASE + path, { redirect: "manual", headers: { cookie: [...who.jar].map(([k, v]) => `${k}=${v}`).join("; "), "x-forwarded-for": `10.87.${Number(RUN) % 250}.1` } });
    for (const c of r.headers.getSetCookie()) {
      const [, k, v] = /^([^=]+)=([^;]*)/.exec(c);
      who.jar.set(k, v);
    }
    assert.equal(r.status, 303);
    return r.headers.get("location");
  };
  const google = new URL(await go("/api/auth/google?next=/cart"));
  assert.equal(google.origin, "https://accounts.google.com");
  const q = google.searchParams;
  assert.equal(q.get("redirect_uri"), `${BASE}/api/auth/google/callback`);
  assert.equal(await go("/api/auth/google/callback?code=x&state=made-up"), "/account/sign-in?error=google_expired&next=%2Fcart", "an answer nobody asked for; the cart is still next");
  await go("/api/auth/google?next=/cart");
  assert.equal(await go("/api/auth/google/callback?error=access_denied&state=x"), "/account/sign-in?error=google_cancelled&next=%2Fcart", "Cancel at Google");
  await go("/api/auth/google?next=/%09/evil.example");
  assert.equal(await go("/api/auth/google/callback?error=server_error&state=x"), "/account/sign-in?error=google_failed", "a fault at Google; never another site");
  const again = new URL(await go("/api/auth/google?next=/cart")).searchParams;
  mock.googleCodes.good = { challenge: again.get("code_challenge"), redirect: again.get("redirect_uri"), claims: { email: `Web.${RUN}@Example.test`, name: "Web Google" } };
  assert.equal(await go(`/api/auth/google/callback?code=good&state=${again.get("state")}`), "/cart");
  assert.equal(await go(`/api/auth/google/callback?code=good&state=${again.get("state")}`), "/account/sign-in?error=google_expired", "the same answer a second time");
  const me = (await who.expect(200, "GET", "/api/account/me")).customer;
  assert.deepEqual([me.email, me.emailVerified, me.name], [`web.${RUN}@example.test`, true, "Web Google"]);
  ctx.googleWeb = me;
});

await step("seller photos: a big phone photo is accepted and stored small", async () => {
  const sharp = (await import("sharp")).default;
  const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: "#888", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).jpeg({ quality: 90 }).toBuffer();
  assert.ok(big.length > 3 * 1024 * 1024, `over the old 3 MB limit (${big.length})`);
  const f = (await seller.expect(201, "POST", "/api/vendor/files", undefined, { form: upload("product_image", big, "phone.jpg", "image/jpeg") })).file;
  assert.equal(f.mime, "image/webp");
  assert.ok(f.size < big.length / 2, `made smaller (${big.length} to ${f.size})`);
});

await step("coupon: admin creates it, checkout applies it, redemption recorded", async () => {
  const code = `E2E${RUN}`;
  await admin.expect(201, "POST", "/api/admin/coupons", { code, title: "E2E flat 200 off", kind: "flat", value: 200, minOrder: 1000, perCustomer: 1, public: false });
  // Coupons apply to Riderzpro's own products; the seller's item rides along so the cancel below can check its stock.
  const lines = [{ id: "all-weather-body-cover", qty: 1, install: false }, { id: `vendor:${ctx.product.slug}`, qty: 1, install: false }];
  const q = await cust.expect(200, "POST", "/api/coupons/check", { code, lines });
  assert.equal(q.quote.discount, 200, JSON.stringify(q.quote));
  const sellerOnly = await cust.call("POST", "/api/coupons/check", { code, lines: lines.slice(1) });
  assert.equal(sellerOnly.status, 409, "not on marketplace items alone");
  const addr = (await cust.expect(200, "GET", "/api/account/addresses")).addresses[0];
  const r = await placePaid(cust, {
    customer: { name: "Test Customer", mobile: custMobile, address: addr.address, city: addr.city, state: addr.state, pincode: addr.pincode },
    lines, couponCode: code,
  });
  ctx.couponOrder = r.order.number;
  // Cash on delivery goes by what is collected: ₹10,100 less ₹200 is within the ₹10,000 limit.
  const cover = (await admin.expect(200, "GET", "/api/admin/products?q=all-weather-body-cover")).rows.find((x) => x.slug === "all-weather-body-cover");
  const priced = (price) => admin.expect(200, "PUT", "/api/admin/products/all-weather-body-cover", { price, mrp: null, stock: cover.stock, status: "live" });
  const cashCode = `CASH${RUN}`;
  await admin.expect(201, "POST", "/api/admin/coupons", { code: cashCode, title: "E2E cash limit", kind: "flat", value: 200, perCustomer: 5, public: false });
  try {
    await priced(10_100);
    await sleep(1100);
    const cash = (couponCode) => cust.call("POST", "/api/orders", { customer: { name: "Test Customer", mobile: custMobile, address: addr.address, city: addr.city, state: addr.state, pincode: addr.pincode }, lines: lines.slice(0, 1), paymentMethod: "cod", ...(couponCode ? { couponCode } : {}) }, { headers: { "x-forwarded-for": "10.9.8.7" } });
    assert.equal((await cash()).json.error, "cod_limit", "over the limit without the coupon");
    const within = await cash(cashCode);
    assert.equal(within.status, 201, within.text.slice(0, 200));
    const placed = (await admin.expect(200, "GET", `/api/admin/orders?q=${within.json.order.number}`)).orders[0];
    await admin.expect(200, "POST", `/api/admin/orders/${placed.id}/order-status`, { to: "cancelled" });
  } finally {
    await admin.expect(200, "PUT", "/api/admin/products/all-weather-body-cover", { price: cover.price, mrp: cover.mrp, stock: cover.stock, status: "live" });
    await sleep(1100);
  }
  const list = await admin.expect(200, "GET", "/api/admin/coupons");
  const c = list.coupons.find((x) => x.code === code);
  assert.ok(c && JSON.stringify(c).match(/"(used|uses|redemptions|redeemed)":1/), `redemption counted: ${JSON.stringify(c).slice(0, 300)}`);
  const again = await cust.call("POST", "/api/coupons/check", { code, lines, mobile: custMobile });
  assert.notEqual(again.status, 200, "once per customer");
  assert.equal((await cust.call("POST", "/api/coupons/check", { code, lines, mobile: mobile(8) })).status, 409, "another number is still the same customer");
  const guest = await client("coupon-guest").call("POST", "/api/coupons/check", { code, lines, mobile: mobile(8) });
  assert.deepEqual([guest.status, guest.json.error], [409, "coupon_sign_in"], "a guest can't be counted, so signs in first");
  const other = client("coupon-other");
  const { devCode } = await other.expect(200, "POST", "/api/account/code/send", { identifier: mobile(9) });
  await other.expect(200, "POST", "/api/account/code/verify", { identifier: mobile(9), code: devCode });
  assert.equal((await other.call("POST", "/api/coupons/check", { code, lines })).status, 200, "somebody else can use it");
  // Removing: an unused code is gone and can be made again; a used one stops working and stays on record.
  const spare = { code: `GONE${RUN}`, title: "E2E spare code", kind: "flat", value: 100, perCustomer: 1, public: false };
  for (let i = 0; i < 2; i++) {
    const { coupon } = await admin.expect(201, "POST", "/api/admin/coupons", spare);
    await admin.expect(200, "POST", `/api/admin/coupons/${coupon.id}`, { action: "remove" });
    assert.ok(!(await admin.expect(200, "GET", "/api/admin/coupons")).coupons.some((x) => x.code === spare.code));
  }
  await admin.expect(200, "POST", `/api/admin/coupons/${c.id}`, { action: "remove" });
  assert.equal((await other.call("POST", "/api/coupons/check", { code, lines })).json.error, "coupon_invalid", "a removed code is refused");
  assert.equal((await admin.expect(200, "GET", "/api/admin/coupons")).coupons.find((x) => x.code === code).status, "ended");
});

await step("admin: cancels the coupon order; stock goes back", async () => {
  const before = (await seller.expect(200, "GET", "/api/vendor/products")).products.find((x) => x.id === ctx.product.id).stock;
  const orders = await admin.expect(200, "GET", `/api/admin/orders?q=${ctx.couponOrder}`);
  const o = (orders.orders ?? orders.items ?? []).find((x) => x.number === ctx.couponOrder);
  assert.ok(o, "order in the admin list");
  const part = (await seller.expect(200, "GET", "/api/vendor/orders")).orders.find((x) => JSON.stringify(x).includes(ctx.couponOrder));
  const early = await admin.call("POST", `/api/admin/orders/${o.id}/order-status`, { to: "cancelled" });
  assert.equal(early.status, 409, "the seller's part must be settled first");
  await admin.expect(200, "POST", `/api/admin/orders/${part.id}/status`, { to: "cancelled", reason: "Customer changed their mind" });
  await admin.expect(200, "POST", `/api/admin/orders/${o.id}/order-status`, { to: "cancelled" });
  const mine = await cust.expect(200, "GET", `/api/account/orders/${ctx.couponOrder}`);
  assert.equal(mine.order.status, "cancelled", "customer sees it cancelled");
  const after = (await seller.expect(200, "GET", "/api/vendor/products")).products.find((x) => x.id === ctx.product.id).stock;
  assert.equal(after, before + 1, "the cancelled unit is back in stock");
});

await step("seller: notifications listed and marked read", async () => {
  const n = await seller.expect(200, "GET", "/api/vendor/notifications");
  const items = n.items ?? n.notifications ?? [];
  assert.ok(items.length > 0, "seller has notifications (approval, orders, freeze)");
  await seller.expect(200, "POST", "/api/vendor/notifications/read", { all: true });
  const after = await seller.expect(200, "GET", "/api/vendor/notifications");
  assert.equal((after.items ?? after.notifications).filter((x) => !x.readAt && !x.read).length, 0);
});

await step("seller: bank change requested, admin approves it", async () => {
  const b = await seller.call("POST", "/api/vendor/settings/bank", { holderName: "Test Seller", accountNumber: "998877665544", confirmAccountNumber: "998877665544", ifsc: "ICIC0004321" });
  assert.ok(b.status === 200 || b.status === 201, `bank change → ${b.status} ${b.text.slice(0, 200)}`);
  const reqs = await admin.expect(200, "GET", "/api/admin/change-requests");
  const r = reqs.items.find((x) => x.vendorId === ctx.vendorId && x.status === "pending") ?? reqs.items.find((x) => JSON.stringify(x).includes(ctx.vendorId));
  assert.ok(r, "request waiting for the admin");
  await admin.expect(200, "POST", `/api/admin/change-requests/${r.id}`, { action: "approve" });
  const d = await admin.expect(200, "GET", `/api/admin/vendors/${ctx.vendorId}`);
  assert.ok(JSON.stringify(d).includes("5544"), "new account's last 4 on the seller record");
});

await step("payouts: a just-delivered order is not payable until the 7-day return window ends", async () => {
  // A payout for real money can't be exercised end to end without waiting 7 days; this checks the
  // rule both ways (not listed, and refused if sent anyway) and that the seller's payouts page answers.
  const due = await admin.expect(200, "GET", "/api/admin/payouts");
  const v = due.vendors.find((x) => x.vendorId === ctx.vendorId);
  assert.ok(!v || !JSON.stringify(v).includes(ctx.vendorOrderId), "not listed as due yet");
  const early = await admin.call("POST", "/api/admin/payouts", { vendorId: ctx.vendorId, vendorOrderIds: [ctx.vendorOrderId], reference: `UTR${RUN}` });
  assert.ok(early.status >= 400 && early.status < 500, `refused: ${early.status} ${early.text.slice(0, 200)}`);
  const mine = await seller.expect(200, "GET", "/api/vendor/payouts");
  assert.ok(JSON.stringify(mine).length > 10);
});

/* ---------------------------------------------------------------- riders */

const rider = client("rider");
const riderMobile = mobile(3);

await step("rider: signs in by code, applies; admin approves", async () => {
  const from = logLines();
  await rider.expect(200, "POST", "/api/rider/code/send", { mobile: riderMobile });
  const code = await codeFor(riderMobile, from);
  await rider.expect(200, "POST", "/api/rider/code/verify", { mobile: riderMobile, code });
  const ap = await rider.call("POST", "/api/rider/apply", { name: "Test Rider", city: "Delhi", vehicleType: "scooter", vehicleNumber: `DL3SAB${RUN.slice(-4)}`, confirmAccurate: true, confirmLicence: true, confirmPrivacy: true });
  assert.ok(ap.status === 200 || ap.status === 201, `apply → ${ap.status} ${ap.text.slice(0, 200)}`);
  const a = ap.json;
  ctx.riderId = a.rider.id;
  await admin.expect(200, "POST", `/api/admin/riders/${ctx.riderId}`, { action: "approve", checked: true });
  await rider.expect(200, "POST", "/api/rider/online", { online: true });
});

await step("rider: delivery job offered, accepted, picked up, delivered with the customer's code; rider paid", async () => {
  const r = await placePaid(cust, {
    customer: { name: "Test Customer", mobile: custMobile, address: "22 Connaught Place, Block B", city: "Delhi", state: "Delhi", pincode: "110001" },
    lines: [{ id: `vendor:${ctx.product.slug}`, qty: 1, install: false }],
  });
  const vo = (await seller.expect(200, "GET", "/api/vendor/orders")).orders.find((x) => JSON.stringify(x).includes(r.order.number));
  await seller.expect(200, "POST", `/api/vendor/orders/${vo.id}/status`, { to: "accepted" });
  const job = await admin.expect(201, "POST", "/api/admin/rider-jobs", { vendorOrderId: vo.id, riderId: ctx.riderId, earning: 120 });
  const jobId = job.job.id;
  await rider.expect(200, "POST", `/api/rider/jobs/${jobId}`, { action: "accept" });
  const early = await rider.call("POST", `/api/rider/jobs/${jobId}`, { action: "pickup" });
  assert.equal(early.status, 409, "no pickup before the seller packs it");
  await seller.expect(200, "POST", `/api/vendor/orders/${vo.id}/status`, { to: "packed" });
  await rider.expect(200, "POST", `/api/rider/jobs/${jobId}`, { action: "pickup" });
  const detail = await cust.expect(200, "GET", `/api/account/orders/${r.order.number}`);
  const code = JSON.stringify(detail).match(/"code":"(\d{4})"/)?.[1];
  assert.ok(code, "customer sees the 4-digit delivery code");
  const wrong = await rider.call("POST", `/api/rider/jobs/${jobId}`, { action: "deliver", code: code === "0000" ? "1111" : "0000" });
  assert.notEqual(wrong.status, 200, "wrong code refused");
  await rider.expect(200, "POST", `/api/rider/jobs/${jobId}`, { action: "deliver", code });
  const sold = (await seller.expect(200, "GET", "/api/vendor/orders")).orders.find((x) => x.id === vo.id);
  assert.equal(sold.status, "delivered", "the seller's order is delivered too");
  const pay = await admin.expect(201, "POST", "/api/admin/rider-payouts", { riderId: ctx.riderId, reference: `UPI${RUN}` });
  assert.equal(pay.payout.amount, 120);
  ctx.riderOrder = r.order.number;
});

await step("customer: order receipt for the delivered order, with no word about GST", async () => {
  const inv = await cust.call("GET", `/account/orders/${ctx.orderNumber}/invoice`);
  assert.equal(inv.status, 200);
  assert.ok(inv.text.includes("Order receipt") && inv.text.includes(ctx.orderNumber));
  assert.ok(!NO_GST.test(shown(inv.text)), shown(inv.text).match(NO_GST)?.[0]);
  for (const page of [`/account/orders/${ctx.orderNumber}`, "/", "/shop", "/cart", "/faq", "/support/payments", "/support/warranty", "/legal/terms", "/legal/privacy", "/garage", "/contact", "/products/riderzpro-9d-floor-mats", "/products/autoform-u-cruze"]) {
    const r = await cust.call("GET", page);
    if (r.status === 404 && page.includes("autoform")) continue;
    assert.equal(r.status, 200, page);
    assert.ok(!NO_GST.test(shown(r.text)), `${page}: ${shown(r.text).match(NO_GST)?.[0]}`);
  }
  // Sellers are asked for their own GSTIN; Riderzpro's commission says nothing of GST.
  assert.ok(!/GST on|18% GST/.test(shown((await cust.call("GET", "/vendor")).text)));
});

/* ------------------------------------------------------ catalogue (database) */

// One of Riderzpro's own products.
const HOUSE = "all-weather-body-cover";
// Each catalogue order uses its own mobile (orders are limited to 5 per mobile per hour).
let houseSeq = 10;
const houseOrder = (qty) => cust.call("POST", "/api/orders", {
  customer: { name: "Test Customer", mobile: mobile(houseSeq++), address: "12 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" },
  lines: [{ id: HOUSE, qty, install: false }], paymentMethod: "online",
});

await step("catalogue: products come from the database; admin price change shows on the site", async () => {
  const list = await admin.expect(200, "GET", `/api/admin/products?q=${HOUSE}`);
  const row = list.rows.find((r) => r.slug === HOUSE);
  assert.ok(row, "house product is a database row");
  ctx.house = row;
  const price = 777 + (Number(RUN) % 100);
  await admin.expect(200, "PUT", `/api/admin/products/${HOUSE}`, { price, mrp: row.mrp, stock: 2, status: "live" });
  await sleep(1100); // other server processes see a change within a second (src/lib/server/catalog.ts)
  const page = await cust.call("GET", `/products/${HOUSE}`);
  assert.ok(page.text.includes(`₹${price}`) || page.text.includes(String(price)), "product page shows the new price");
  const search = await cust.expect(200, "GET", "/search-index.json");
  assert.ok(JSON.stringify(search).includes(String(price)), "search shows the new price");
  ctx.housePrice = price;
});

await step("shop: a page carries its first 24 products; the whole list comes separately, is current and holds nothing private", async () => {
  const list = async (name) => (await cust.expect(200, "GET", `/api/catalog/list?list=${name}`)).items;
  const all = await list("shop");
  assert.ok(all.length > 24, "more than a page of products");
  assert.equal(all.find((i) => i.slug === HOUSE)?.price, ctx.housePrice, "the price changed a moment ago is in it");
  const shown = async (url) => new Set([...(await cust.call("GET", url)).text.matchAll(/<h3[^>]*><a[^>]*href="([^"]+)"/g)].map((m) => m[1]));
  const first = await shown("/shop");
  assert.equal(first.size, 24, "24 cards on the page");
  assert.ok([...first].every((href) => all.some((i) => i.href === href)), "all of them from the list");
  const dear = all.filter((i) => i.buyable && i.price !== null).sort((a, b) => b.price - a.price)[0];
  assert.ok((await shown("/shop?sort=price-desc")).has(dear.href), "a link with a sort order is answered by the server");
  assert.equal((await shown(`/shop?q=${encodeURIComponent(dear.title)}`)).has(dear.href), true, "and one with a search");
  for (const q of ["headlight", "floormat", "seat covr", "4ch amp"]) {
    const page = await shown(`/shop?q=${encodeURIComponent(q)}`);
    assert.ok(page.size > 0, `the shop finds "${q}"`);
    const inApp = await (await fetch(`${BASE}/api/app/v1/products?q=${encodeURIComponent(q)}`, { headers: { "x-riderzpro-app": "android/1.0.0" } })).json();
    assert.deepEqual([...page].map((h) => h.split("/").pop()), inApp.products.map((p) => p.slug), `"${q}" gives the same products in the same order in the app`);
  }
  for (const [name, belongs] of [["department:interior", (i) => i.category === "interior"], ["brand:recoil", (i) => i.brand === "recoil"]]) {
    const some = await list(name);
    assert.ok(some.length > 0 && some.every(belongs), `${name} holds only its own products`);
  }
  for (const name of ["", "nope", "department:nope", "brand:", "collection:constructor", "store:no-such-store"]) assert.equal((await cust.call("GET", `/api/catalog/list?list=${name}`)).status, 404, name);
  for (const secret of ["email", "mobile", "dealer", "cost_price", "gstin", "bank"]) assert.ok(!all.some((i) => secret in i || secret in (i.seller ?? {})), `no ${secret}`);
  const url = `${BASE}/api/catalog/list?list=shop`;
  const etag = (await fetch(url)).headers.get("etag");
  assert.equal((await fetch(url, { headers: { "If-None-Match": `W/${etag}` } })).status, 304, "nothing changed: a short answer");
});

await step("search engines: the sitemap follows the catalogue, robots.txt lets them see product photos", async () => {
  const map = (await cust.call("GET", "/sitemap.xml")).text;
  const entry = map.split("<url>").find((u) => u.includes(`/products/${HOUSE}<`));
  assert.ok(entry, "the product is in it");
  assert.ok(Date.now() - Date.parse(/<lastmod>([^<]+)/.exec(entry)[1]) < 10 * 60_000, "with the time of its last change");
  assert.ok(!map.split("<url>").find((u) => u.includes("/faq<")).includes("lastmod"), "and no made-up date on other pages");
  const rules = (await cust.call("GET", "/robots.txt")).text;
  // As search engines read it: of the rules that match, the longest one counts.
  const allowed = (path) => {
    const hits = [...rules.matchAll(/^(Allow|Disallow): (\S+)$/gm)]
      .filter(([, , rule]) => new RegExp(`^${rule.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}`).test(path))
      .sort((a, b) => b[2].length - a[2].length);
    return hits[0]?.[1] !== "Disallow";
  };
  for (const path of ["/", "/shop", `/products/${HOUSE}`, "/api/files/fil_abcdefghij", "/_next/image?url=%2Fapi%2Ffiles%2Ffil_abcdefghij&w=640&q=75", "/_next/static/chunks/a.js", "/cart", "/account/sign-in", "/blog", "/shop/covers-guards/bike-covers"]) assert.ok(allowed(path), `${path} may be read`);
  for (const path of ["/api/orders", "/admin", "/shop?q=cover", "/shop?sort=price-asc"]) assert.ok(!allowed(path), `${path} stays out`);
});

/** What the cart says about one line of the house product (POST /api/cart/check). */
const cartCheck = async (qty, id = HOUSE) => (await cust.expect(200, "POST", "/api/cart/check", { lines: [{ id, qty }] })).lines[0];

await step("cart: marks fewer left, sold out and no longer sold before payment", async () => {
  const enough = await cartCheck(2);
  assert.equal(enough.state, "ok", "2 in stock, 2 wanted");
  assert.ok(Number.isInteger(enough.price) && enough.price > 0, "with today's price");
  const short = await cartCheck(3);
  assert.equal(short.state, "short", "2 in stock, 3 wanted");
  assert.equal(short.left, 2);
  assert.equal((await cartCheck(1, "no-such-product-e2e")).state, "gone");
  assert.equal((await cartCheck(1, `${HOUSE}?no-such-option=x`)).state, "gone");
  assert.equal((await cartCheck(1, "vendor:no-such-product-e2e")).state, "gone");
});

await step("catalogue: orders take counted stock; sold out is refused; a cancel puts it back", async () => {
  const r = await houseOrder(2);
  assert.equal(r.status, 201, r.text.slice(0, 200));
  assert.equal(r.json.order.total, ctx.housePrice * 2 + (ctx.housePrice * 2 >= 2000 ? 0 : 149), "server priced it from the database");
  let row = (await admin.expect(200, "GET", `/api/admin/products?q=${HOUSE}`)).rows[0];
  assert.equal(row.stock, 0, "2 − 2 = 0");
  const page = await cust.call("GET", `/products/${HOUSE}`);
  assert.ok(page.text.includes("Out of stock"), "product page says out of stock");
  const more = await houseOrder(1);
  assert.equal(more.status, 400, "can't order a sold-out product");
  assert.equal((await cartCheck(1)).state, "sold_out", "the cart marks it sold out");
  const orders = await admin.expect(200, "GET", `/api/admin/orders?q=${r.json.order.number}`);
  const o = (orders.orders ?? orders.items).find((x) => x.number === r.json.order.number);
  await admin.expect(200, "POST", `/api/admin/orders/${o.id}/order-status`, { to: "cancelled" });
  row = (await admin.expect(200, "GET", `/api/admin/products?q=${HOUSE}`)).rows[0];
  assert.equal(row.stock, 2, "cancelled order's stock is back");
});

await step("catalogue: hidden products leave the shop and their page; restored afterwards", async () => {
  await admin.expect(200, "PUT", `/api/admin/products/${HOUSE}`, { price: ctx.house.price, mrp: ctx.house.mrp, stock: ctx.house.stock, status: "hidden" });
  await sleep(1100);
  assert.equal((await cust.call("GET", `/products/${HOUSE}`)).status, 404);
  const search = await cust.expect(200, "GET", "/search-index.json");
  assert.ok(!JSON.stringify(search).includes(`/products/${HOUSE}"`), "not in search");
  assert.equal((await houseOrder(1)).status, 400, "can't be ordered");
  assert.equal((await cartCheck(1)).state, "gone", "the cart marks it no longer sold");
  await admin.expect(200, "PUT", `/api/admin/products/${HOUSE}`, { price: ctx.house.price, mrp: ctx.house.mrp, stock: ctx.house.stock, status: "live" });
  await sleep(1100);
  assert.equal((await cust.call("GET", `/products/${HOUSE}`)).status, 200);
  const bad = await admin.call("PUT", `/api/admin/products/${HOUSE}`, { price: 5000, mrp: 100, stock: null, status: "live" });
  assert.equal(bad.status, 400, "price above MRP refused");
});

/* ------------------------------------------------- Riderzpro as a seller */

const house = client("house-seller");
const housePath = (slug = HOUSE) => `/api/vendor/house/products/${slug}`;
/** The same customer on another network, so these orders do not use up the per-visitor limit. */
const elsewhere = () => {
  const c = client("customer-on-mobile-data");
  for (const [k, v] of cust.jar) c.jar.set(k, v);
  return c;
};
const appProduct = async (slug) => (await fetch(`${BASE}/api/app/v1/products/${slug}`, { headers: { "x-riderzpro-app": "android/1.0.0" } })).json();

await step("riderzpro store: the owner makes its login; the whole range belongs to it; its panel opens", async () => {
  const login = { email: `house${RUN}@example.test`, mobile: mobile(7), fullName: "House Tester", businessType: "Proprietorship", password: "housepass12345" };
  assert.equal((await admin.call("PUT", "/api/admin/house-store", { ...login, password: "short" })).status, 400);
  assert.equal((await admin.call("PUT", "/api/admin/house-store", { ...login, email: sellerEmail })).status, 409, "another seller's email is refused");
  const { store } = await admin.expect(200, "PUT", "/api/admin/house-store", login);
  await house.expect(200, "POST", "/api/vendor/auth/signin", { identifier: login.email, password: login.password });
  const { products } = await house.expect(200, "GET", "/api/vendor/house/products");
  assert.equal(products.length, store.products, "every product is its own");
  assert.ok(products.length > 300 && products.some((p) => p.slug === HOUSE));
  for (const p of ["", "/products", "/products/new", "/products/import", `/products/${HOUSE}`, "/inventory", "/pricing", "/orders", "/settings", "/notifications"]) {
    assert.equal((await house.call("GET", `/vendor/dashboard${p}`)).status, 200, `panel page ${p || "/"}`);
  }
  const page = (await cust.call("GET", "/sellers/riderzpro")).text;
  assert.ok(page.includes("own store") && page.includes("Sold and sent by Riderzpro itself"));
  assert.ok((await cust.call("GET", `/products/${HOUSE}`)).text.includes('href="/sellers/riderzpro"'));
  assert.equal((await admin.call("GET", "/admin/riderzpro-store")).status, 200);
});

await step("riderzpro store: only Riderzpro can use it; it can't be frozen; another seller can't touch its products", async () => {
  for (const who of [seller, cust]) {
    const want = who === seller ? 403 : 401;
    assert.equal((await who.call("GET", "/api/vendor/house/products")).status, want);
    assert.equal((await who.call("PATCH", housePath(), { price: 1 })).status, want);
    assert.equal((await who.call("POST", "/api/vendor/house/products", {})).status, want);
    assert.equal((await who.call("POST", "/api/vendor/house/orders/x", { to: "cancelled" })).status, want);
    assert.equal((await who.call("POST", "/api/vendor/house/uploads", undefined, { form: upload("catalog_photo", PNG, "a.png", "image/png") })).status, want);
  }
  const me = (await house.expect(200, "GET", "/api/vendor/me")).vendor;
  assert.equal((await admin.call("POST", `/api/admin/vendors/${me.id}/decision`, { action: "suspend", reason: "Trying to freeze the house" })).status, 409);
});

await step("riderzpro store: a sheet of another maker's products: its brand, one page with a price per car, updated by SKU", async () => {
  const brand = `Accu${RUN}`;
  const sheet = (rows) => {
    const f = new FormData();
    f.set("file", new Blob([["SKU,Brand Name,Product Type,Car Make,Car Model,Selling Price (INR),MRP (INR),Stock,Parent SKU,Listing Name,Department,Sub Category", ...rows].join("\n")], { type: "text/csv" }), "accu.csv");
    return { form: f };
  };
  const at = (sku, make, model, price, b = brand) => `${sku}-${RUN},${b},7D Mats,${make},${model},${price},9000,10,ACC7D${RUN},${brand} 7D Mats,Interior,Floor Mats`;
  const parse = async (rows) => (await house.expect(200, "POST", "/api/vendor/house/products/import/parse", undefined, sheet(rows))).rows;
  const save = (r, status = 200) => house.expect(status, "POST", "/api/vendor/house/products/import/row", { listing: r.input, photos: [], imageUrls: [] });
  const rows = await parse([at("CRETA", "Hyundai", "Creta", 4999), at("SWIFT", "Maruti Suzuki", "Swift", 4499)]);
  assert.deepEqual(rows.map((r) => [r.errors.length, r.existing]), [[0, null], [0, null]]);
  const [creta, swift] = [await save(rows[0]), await save(rows[1])];
  assert.ok(creta.created && creta.slug.startsWith(`accu${RUN}-7d-mats-for-hyundai-creta`), creta.slug);
  await sleep(1100);
  const see = async (slug) => shown((await cust.call("GET", `/products/${slug}`)).text);
  const page = await see(creta.slug);
  assert.ok(page.includes(brand) && page.includes("4,999") && page.includes("Swift"), "its brand, its price, and the way to the other car");
  assert.ok((await see(swift.slug)).includes("4,499"));
  const listed = (await (await fetch(`${BASE}/api/catalog/list?list=shop`)).json()).items.filter((i) => i.brandName === brand);
  assert.equal(listed.length, 1, "one card in the shop");
  assert.equal(listed[0].brand, `mp-accu${RUN}`);
  // The same SKU again, without a brand: the price changes, the brand and the address stay.
  const [again] = await parse([at("CRETA", "Hyundai", "Creta", 4799, "")]);
  assert.equal(again.existing, creta.slug);
  assert.deepEqual(await save(again).then((r) => [r.slug, r.created]), [creta.slug, false]);
  await sleep(1100);
  const now = await see(creta.slug);
  assert.ok(now.includes("4,799") && now.includes(brand));
  await save({ input: { ...again.input, sku: `BLAU-${RUN}`, brand: "Blaupunkt" } }, 400);
  for (const s of [creta.slug, swift.slug]) await house.expect(200, "PATCH", `/api/vendor/house/products/${s}`, { status: "hidden" });
});

await step("riderzpro store: price, details, photos and stock change on the website and the app at once", async () => {
  const before = (await house.expect(200, "GET", housePath())).product;
  const { file } = await house.expect(201, "POST", "/api/vendor/house/uploads", undefined, { form: upload("catalog_photo", PNG, "a.png", "image/png") });
  const price = 1234;
  try {
    const { product } = await house.expect(200, "PATCH", housePath(), {
      price, mrp: 2345, stock: 3, stockWas: before.stock, title: `House edit ${RUN}`, highlights: ["Changed by the seller"], photos: [file.id, ...before.photos.map((_, i) => i)],
    });
    assert.equal(product.photos.length, before.photos.length + 1);
    await sleep(1100);
    const page = (await cust.call("GET", `/products/${HOUSE}`)).text;
    assert.ok(page.includes(`House edit ${RUN}`) && page.includes("Changed by the seller") && page.includes(file.id));
    assert.ok(JSON.stringify(await cust.expect(200, "GET", "/search-index.json")).includes(`House edit ${RUN}`), "search too");
    const inApp = JSON.stringify(await appProduct(HOUSE));
    assert.ok(inApp.includes(`House edit ${RUN}`) && inApp.includes(String(price)), "the app too");
    assert.equal((await house.call("PATCH", housePath(), { stock: 9, stockWas: 99 })).status, 409, "a stale stock count is refused");
    assert.equal((await house.call("PATCH", housePath(), { price: 9999 })).status, 400, "price above MRP");
    assert.equal((await house.call("PATCH", housePath(), { photos: ["fil_notarealphoto1"] })).status, 400);
    assert.equal((await house.call("PATCH", housePath("no-such-product"), { price: 1 })).status, 404);
  } finally {
    await house.expect(200, "PATCH", housePath(), {
      price: before.price, mrp: before.mrp, stock: before.stock, title: before.title, highlights: before.highlights, photos: before.photos.map((_, i) => i + 1),
    });
  }
  const after = (await house.expect(200, "GET", housePath())).product;
  assert.deepEqual([after.title, after.price, after.stock, after.photos, after.options], [before.title, before.price, before.stock, before.photos, before.options]);
});

await step("riderzpro store: every product sells unless it is marked Coming soon; one without a price sells once it has one", async () => {
  const { products } = await house.expect(200, "GET", "/api/vendor/house/products");
  assert.ok(products.every((p) => p.sale === "on" || p.sale === "off"), "nothing follows the old covers rule");
  const mats = products.find((p) => /floor mat/i.test(p.title) && p.price && p.sale === "on");
  assert.equal((await cartCheck(1, mats.slug)).state, "ok", "not only covers");
  assert.equal((await house.call("PATCH", housePath(), { sale: "rule" })).status, 400);
  try {
    assert.equal((await house.expect(200, "PATCH", housePath(), { sale: "off" })).product.state, "soon");
    await sleep(1100);
    assert.equal((await cartCheck(1)).state, "coming_soon");
  } finally {
    await house.expect(200, "PATCH", housePath(), { sale: "on" });
  }
  const bare = products.find((p) => p.state === "no_price" && p.brand === "RECOIL");
  await house.expect(200, "PATCH", housePath(bare.slug), { title: `${bare.title} ` });
  try {
    assert.equal((await house.expect(200, "PATCH", housePath(bare.slug), { price: 900, mrp: 1000 })).product.state, "selling");
    await sleep(1100);
    assert.equal((await cartCheck(1, bare.slug)).state, "ok");
  } finally {
    await house.expect(200, "PATCH", housePath(bare.slug), { price: null, mrp: bare.mrp });
  }
  await sleep(1100);
  assert.equal((await cartCheck(1)).state, "ok");
});

await step("riderzpro store: installation on, self or not required shows on the page and the app; only the offered price can be ordered", async () => {
  const was = (await house.expect(200, "GET", housePath())).product.install;
  const set = async (install) => {
    const r = await house.expect(200, "PATCH", housePath(), { install });
    await sleep(1100);
    return { product: r.product, page: (await cust.call("GET", `/products/${HOUSE}`)).text, app: (await appProduct(HOUSE)).product };
  };
  const withIt = [{ id: HOUSE, qty: 1, install: true }];
  try {
    assert.equal((await house.call("PATCH", housePath(), { install: { mode: "offered", price: null } })).status, 400, "a price is needed");
    const on = await set({ mode: "offered", price: 650 });
    assert.ok(on.page.includes("Self installation") && on.page.includes("With installation") && on.page.includes("650"));
    assert.deepEqual([on.app.installChoice, on.app.installation.price], ["offered", 650]);
    assert.equal((await cartCheck(1)).install, 650);
    // Installation is sold only in the cities where it is done; the product itself goes anywhere.
    const far = { name: "Test Customer", mobile: mobile(houseSeq++), address: "12 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" };
    const tooFar = await elsewhere().call("POST", "/api/orders", { customer: far, lines: withIt, paymentMethod: "cod" });
    assert.deepEqual([tooFar.status, tooFar.json?.error], [400, "no_install_here"], JSON.stringify(tooFar.json));
    const sameState = await elsewhere().call("POST", "/api/orders", { customer: { ...far, city: "Udaipur", state: "Rajasthan", pincode: "313001" }, lines: withIt, paymentMethod: "cod" });
    assert.equal(sameState.json?.error, "no_install_here", "a city of the state that isn't served");
    const near = await elsewhere().call("POST", "/api/orders", { customer: { ...far, city: "Jaipur", state: "Rajasthan", pincode: "302001" }, lines: withIt, paymentMethod: "cod" });
    assert.notEqual(near.json?.error, "no_install_here");
    const cities = "Delhi, Gurugram, Faridabad, Panipat, Noida, Greater Noida, Ghaziabad, Jaipur and Dehradun";
    const text = async (path) => (await cust.call("GET", path)).text;
    assert.ok(!on.page.includes("Panipat") && !(await text("/")).includes("Panipat"), "named on the installation page only");
    assert.ok((await text("/garage")).includes(cities));
    const self = await set({ mode: "self", price: null });
    assert.ok(self.page.includes("you fit it yourself") && !self.page.includes("With installation"));
    assert.equal(self.app.installChoice, "self");
    const refused = await elsewhere().call("POST", "/api/orders", { customer: { name: "Test Customer", mobile: mobile(houseSeq++), address: "12 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" }, lines: withIt, paymentMethod: "cod" });
    assert.equal(refused.status, 400, "installation can't be ordered when it is off");
    const none = await set({ mode: "none", price: null });
    assert.ok(none.page.includes("No installation required"));
    assert.equal(none.app.installChoice, "none");
  } finally {
    await set(was);
  }
});

await step("website visits: people are counted, bots and private addresses are not, and the admin page shows them", async () => {
  const visit = (ua, body) => fetch(`${BASE}/api/visits`, { method: "POST", headers: { origin: BASE, "content-type": "application/json", "user-agent": ua, "x-real-ip": "203.0.113.77" }, body: JSON.stringify(body) }).then((r) => r.status);
  const phoneUa = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36";
  assert.equal(await visit(phoneUa, { path: "/blog/visit-count-e2e", referrer: "https://www.instagram.com/", first: true, ms: 1200 }), 200);
  assert.equal(await visit(phoneUa, { path: "/account/orders/RZP-VISIT1" }), 200);
  assert.equal(await visit("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", { path: "/blog/visit-bot-e2e", first: true }), 200);
  assert.equal((await fetch(`${BASE}/api/visits`, { method: "POST", headers: { origin: "https://elsewhere.example", "content-type": "application/json", "user-agent": phoneUa }, body: "{}" })).status, 403);
  const page = (await admin.call("GET", "/admin/website")).text;
  assert.ok(page.includes("/blog/visit-count-e2e") && page.includes("Instagram"));
  assert.ok(!page.includes("RZP-VISIT1") && !page.includes("visit-bot-e2e"));
});

await step("riderzpro store: a product from a maker's price list says self installation until it gets an installation price", async () => {
  const slug = "spl4200-4";
  const see = async () => {
    await sleep(1100);
    const items = (await (await fetch(`${BASE}/api/catalog/list?list=shop`)).json()).items;
    return { page: (await cust.call("GET", `/products/${slug}`)).text, app: (await appProduct(slug)).product, item: items.find((i) => i.slug === slug), marked: items.filter((i) => i.installation) };
  };
  const listed = await see();
  assert.ok(listed.page.includes("you fit it yourself") && !/Ask us for the price|With installation|with installation/.test(listed.page), "the page doesn't offer it");
  assert.deepEqual([listed.app.installChoice, listed.app.installation, listed.item.installation], ["self", null, false]);
  assert.ok(listed.marked.length > 0 && listed.marked.every((i) => i.brand === "riderzpro"), "the filter and \"Fitted by us\" hold only products with a price");
  assert.deepEqual((await house.expect(200, "GET", housePath(slug))).product.install, { mode: "self", price: null }, "the seller panel says the same");
  try {
    await house.expect(200, "PATCH", housePath(slug), { install: { mode: "offered", price: 900 } });
    const on = await see();
    assert.ok(on.page.includes("With installation") && on.item.installation, "a price switches it on");
  } finally {
    await house.expect(200, "PATCH", housePath(slug), { install: { mode: "self", price: null } });
  }
});

await step("riderzpro store: a product with only a page has a shop card while it is sold", async () => {
  const slug = "manl100-2";
  const shopHas = async () => JSON.stringify(await cust.expect(200, "GET", "/search-index.json")).includes(`/products/${slug}"`);
  const was = (await house.expect(200, "GET", housePath(slug))).product;
  try {
    await house.expect(200, "PATCH", housePath(slug), { sale: "off", stock: 10, stockWas: was.stock });
    await sleep(1100);
    assert.ok(!(await shopHas()), "Coming soon: only its page");
    await house.expect(200, "PATCH", housePath(slug), { sale: "on" });
    await sleep(1100);
    assert.ok(await shopHas());
    assert.equal((await cartCheck(10, slug)).state, "ok");
    assert.equal((await cartCheck(11, slug)).left, 10);
  } finally {
    await house.expect(200, "PATCH", housePath(slug), { sale: "on", stock: was.stock, stockWas: 10 });
  }
});

await step("riderzpro store: an order for its product is confirmed and delivered from the panel", async () => {
  const r = await elsewhere().expect(201, "POST", "/api/orders", {
    customer: { name: "Test Customer", mobile: mobile(houseSeq++), address: "12 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" },
    lines: [{ id: HOUSE, qty: 1, install: false }], paymentMethod: "cod",
  });
  const page = (await house.call("GET", "/vendor/dashboard/orders")).text;
  assert.ok(page.includes(r.order.number), "it is on the orders page");
  const all = await admin.expect(200, "GET", `/api/admin/orders?q=${r.order.number}`);
  const id = all.orders[0].id;
  const billPage = `/vendor/dashboard/orders/${id}/invoice`;
  const billText = async (who, url = billPage) => shown((await who.call("GET", url)).text);
  assert.ok((await billText(house)).includes("The bill is made when you confirm the order"), "no bill before confirming");
  assert.ok(!page.includes(billPage), "nor its button");
  await house.expect(200, "POST", `/api/vendor/house/orders/${id}`, { to: "confirmed" });
  assert.ok((await house.call("GET", "/vendor/dashboard/orders")).text.includes(billPage), "the Bill button");
  assert.ok((await billText(house)).includes("Order receipt"), "the bill opens once confirmed");
  assert.equal((await seller.call("GET", billPage)).status, 404, "other sellers never see it");
  assert.equal((await shop.call("GET", billPage)).status, 404);
  const custBill = `/account/orders/${r.order.number}/invoice`;
  assert.ok((await billText(cust, custBill)).includes("Your bill will be here once your order is delivered"), "not for the customer yet");
  assert.ok((await billText(admin, `/admin/orders/${id}/invoice`)).includes("Order receipt"), "the admin may");
  const move = (body, want = 200) => house.expect(want, "POST", `/api/vendor/house/orders/${id}`, body);
  assert.ok((await move({ to: "shipped", trackingUrl: "javascript:alert(1)" }, 400)).fields.trackingUrl);
  const { order: sent } = await move({ to: "shipped", courier: "Test Courier", trackingNumber: "TC1", trackingUrl: "https://courier.example/TC1" });
  assert.deepEqual([sent.step, sent.own.courier, sent.own.trackingNumber], ["shipped", "Test Courier", "TC1"]);
  assert.ok(!(await billText(cust, custBill)).includes("Order receipt"), "nor while shipped");
  assert.equal((await move({ to: "delivered" })).order.step, "delivered");
  assert.ok((await billText(cust, custBill)).includes("Order receipt"), "the customer has it once delivered");
  await move({ to: "returned" }, 400);
  assert.equal((await move({ to: "returned", reason: "Wrong size" })).order.step, "returned");
  assert.ok((await billText(cust, custBill)).includes("Goods returned"), "marked on the bill");
  assert.equal((await client("nobody").call("POST", `/api/admin/orders/${id}/own-part`, { to: "delivered" })).status, 409, "the open development admin, but the order is past that");
  const done = (await admin.expect(200, "GET", `/api/admin/orders?q=${r.order.number}`)).orders[0];
  assert.deepEqual([done.status, done.paymentStatus], ["completed", "paid"]);
  const others = (await admin.expect(200, "GET", `/api/admin/orders?q=${ctx.orderNumber}`)).orders[0];
  assert.equal((await house.call("POST", `/api/vendor/house/orders/${others.id}`, { to: "cancelled" })).status, 404, "not another seller's order");
});

/* ---------------------------------------------------------------- reviews */

await step("reviews: only delivered orders can be reviewed, once; nothing shows before approval", async () => {
  const page = await cust.call("GET", `/account/orders/${ctx.orderNumber}`);
  assert.ok(page.text.includes("How was your order?"), "delivered order offers a review");
  const body = `Seat covers fitted perfectly, run ${RUN}. Delivery was quick.`;
  await cust.expect(201, "POST", "/api/account/reviews", { orderNumber: ctx.orderNumber, productSlug: null, rating: 5, title: "Great fit", body, name: "Test Customer", city: "Bengaluru", vehicle: "Mahindra Thar" });
  const again = await cust.call("POST", "/api/account/reviews", { orderNumber: ctx.orderNumber, productSlug: null, rating: 5, body, name: "Test Customer" });
  assert.equal(again.status, 409, "one review per order");
  const notMine = await client("stranger2").call("POST", "/api/account/reviews", { orderNumber: ctx.orderNumber, productSlug: null, rating: 1, body: "never bought anything here", name: "Fake" });
  assert.equal(notMine.status, 401, "signed-in customers only");
  const home = await cust.call("GET", "/");
  assert.ok(!home.text.includes(`run ${RUN}`), "not on the site before approval");
  ctx.reviewBody = body;
});

await step("reviews: a Riderzpro product review after the order is completed; ratings follow approvals", async () => {
  const r = await placePaid(cust, {
    customer: { name: "Test Customer", mobile: mobile(houseSeq++), address: "12 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" },
    lines: [{ id: HOUSE, qty: 1, install: false }],
  });
  const number = r.order.number;
  // The order was placed on another mobile; it still joins the signed-in account. Paid, so it is confirmed already.
  const early = await cust.call("POST", "/api/account/reviews", { orderNumber: number, productSlug: HOUSE, rating: 4, body: "Good leather, stitching is neat.", name: "Test Customer" });
  assert.equal(early.status, 409, "not before the order is completed");
  assert.match(number, /^RZP-10[3-9]\d{3}$/, "order numbers count up");
  const asked = async () => (await cust.expect(200, "GET", "/api/account/reviews")).ask?.number ?? null;
  assert.notEqual(await asked(), number, "nobody is asked before the order has arrived");
  const o = (await admin.expect(200, "GET", `/api/admin/orders?q=${number}`)).orders.find((x) => x.number === number);
  await admin.expect(200, "POST", `/api/admin/orders/${o.id}/order-status`, { to: "completed" });
  assert.equal(await asked(), number, "a delivered order is asked about");
  assert.equal((await client("nobody").expect(200, "GET", "/api/account/reviews")).ask, null);
  assert.ok((await cust.call("GET", `/account/orders/${number}?stars=4`)).text.includes("How was your order?"));
  const whatsapp = (await admin.call("GET", `/admin/orders/${o.id}`)).text;
  assert.ok(whatsapp.includes("Ask for a review on WhatsApp") && whatsapp.includes(encodeURIComponent(`/account/orders/${number}#review`)));
  await cust.expect(201, "POST", "/api/account/reviews", { orderNumber: number, productSlug: HOUSE, rating: 4, title: "Neat stitching", body: `Good leather, stitching is neat. ${RUN}`, name: "Test Customer" });

  assert.notEqual(await asked(), number, "and not again once it is reviewed");
  assert.ok(!(await admin.call("GET", `/admin/orders/${o.id}`)).text.includes("Ask for a review on WhatsApp"));
  const pending = await admin.expect(200, "GET", "/api/admin/reviews?status=pending");
  const mine = pending.items.filter((x) => x.body.includes(RUN));
  assert.equal(mine.length, 2, "both reviews wait for the admin");
  for (const m of mine) await admin.expect(200, "POST", `/api/admin/reviews/${m.id}`, { action: "approve" });
  await sleep(1100);

  const home = await cust.call("GET", "/");
  assert.ok(home.text.includes(`run ${RUN}`), "approved review on the home page");
  const product = await cust.call("GET", `/products/${HOUSE}`);
  assert.ok(product.text.includes("Customer reviews"), "product page lists its reviews");
  assert.ok(product.text.includes("aggregateRating"), "rating offered to search engines");
  const why = await cust.call("GET", "/why-riderzpro");
  for (const page of [home.text, why.text]) {
    for (const words of ["3,000+", "4.87", "Top Sellers"]) assert.ok(page.includes(words), `the owner's figures: ${words}`);
    // For people to read; search engines get only ratings that come from reviews on the site.
    for (const [, ld] of page.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) assert.ok(!ld.includes("4.87"));
  }
});

/* ---------------------------------------------------- cars and builds (database) */

const adminUpload = (kind) => admin.expect(201, "POST", "/api/admin/uploads", undefined, { form: upload(kind, PNG, "photo.png", "image/png") });

await step("builds: no sample builds; a live build shows with its photo", async () => {
  // Off unless the setting is on: then the showcase leads to the shop (src/lib/data/studio.ts).
  const on = process.env.NEXT_PUBLIC_STUDIO_SERVICES_LIVE === "true";
  if (!on) {
    for (const [from, to] of [["/builds", "/shop"], ["/ppf/quote", "/shop/covers-guards"], ["/off-road", "/shop/off-roading"], ["/build", "/shop"]]) {
      const r = await fetch(`${BASE}${from}`, { redirect: "manual" });
      assert.equal(r.status, 307, from);
      assert.equal(new URL(r.headers.get("location"), BASE).pathname, to);
    }
    return;
  }
  const before = await cust.call("GET", "/builds");
  assert.ok(!before.text.includes("PROJECT DUST"), "the old sample builds are gone");
  const photo = await adminUpload("build_photo");
  const build = { status: "live", title: `Trail ${RUN}`, vehicle: "2023 Mahindra Thar", owner: null, city: "Bengaluru", cost: 250000, weeks: 3,
    brief: "Lift, lights and recovery gear for weekend trails.", tag: "Off-Road", mods: [{ group: "Suspension", items: ["2-inch lift"] }], shop: [HOUSE], photoIds: [photo.file.id] };
  const created = (await admin.expect(201, "POST", "/api/admin/builds", build)).build;
  await sleep(200);
  const page = await cust.call("GET", `/builds/${created.slug}`);
  assert.equal(page.status, 200);
  assert.ok(page.text.includes(`Trail ${RUN}`.toUpperCase()) || page.text.includes(`Trail ${RUN}`));
  assert.ok((await cust.call("GET", "/off-road")).text.includes(created.slug), "off-road page lists it");
  await admin.expect(200, "PUT", `/api/admin/builds/${created.id}`, { ...build, status: "archived" });
  assert.equal((await cust.call("GET", `/builds/${created.slug}`)).status, 404, "archived build is gone");
});

/* ------------------------------------------------- the buyer app's API (/api/app/v1) */

/** A phone: no cookies and no Origin, only the app header and its token. */
function phone(label) {
  const p = { token: null };
  p.raw = async (method, path, body, headers = {}) => {
    const res = await fetch(`${BASE}/api/app/v1${path}`, {
      method,
      headers: {
        "x-riderzpro-app": "android/1.0.0",
        "x-forwarded-for": `${NET(1)}.${(label.length * 7) % 250 + 1}`,
        ...(p.token ? { authorization: `Bearer ${p.token}` } : {}),
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* 304 or html */ }
    return { status: res.status, json, text, headers: res.headers };
  };
  p.expect = async (want, method, path, body, headers) => {
    const r = await p.raw(method, path, body, headers);
    if (r.status !== want) throw new Error(`app ${method} ${path} → ${r.status} (wanted ${want}) ${r.text.slice(0, 400)}`);
    return r.json;
  };
  p.signIn = async (id) => {
    const from = logLines();
    await p.expect(200, "POST", "/auth/code/send", { identifier: id });
    const r = await p.expect(200, "POST", "/auth/code/verify", { identifier: id, code: await codeFor(id, from) });
    p.token = r.token;
    return r;
  };
  return p;
}
const app = phone("app");
const appMobile = mobile(61);
const APP_SELLER = `e2e-store-${RUN}`;
const requestId = () => randomBytes(18).toString("base64url");
const appWho = { name: "App Buyer", mobile: appMobile, address: "21 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" };

await step("app: settings, cars and categories; the app header is needed; an unchanged answer is not sent twice", async () => {
  assert.equal((await fetch(`${BASE}/api/app/v1/config`)).status, 400, "without the app header");
  const { config } = await app.expect(200, "GET", "/config");
  assert.equal(config.payments.online, true);
  assert.equal(config.payments.cod, true);
  assert.equal(config.payments.upi, true);
  assert.equal(config.delivery.freeOver, 2000);
  assert.ok(config.states.includes("Karnataka"));
  assert.ok(config.searchSuggestions.length > 0);
  for (const q of config.searchSuggestions) assert.ok((await app.expect(200, "GET", `/products?q=${encodeURIComponent(q)}`)).total > 0, `"${q}" finds something`);
  assert.ok((await app.expect(200, "GET", "/vehicles")).vehicles.some((v) => v.slug === "thar" && v.make === "Mahindra"));
  const { categories } = await app.expect(200, "GET", "/categories");
  assert.ok(categories.length > 0 && categories.every((c) => c.count > 0 && c.groups.every((g) => g.count > 0)), "no empty categories");
  const first = await app.raw("GET", "/categories");
  const again = await app.raw("GET", "/categories", undefined, { "if-none-match": first.headers.get("etag") });
  assert.equal(again.status, 304);
  assert.equal(again.text, "");
});

await step("app: products page through without gaps; price and stock are the website's own; search, filters and sorting work", async () => {
  const all = [];
  let next = null;
  let first;
  do {
    const page = await app.expect(200, "GET", `/products${next ? `?cursor=${next}` : ""}`);
    first ??= page;
    all.push(...page.products);
    next = page.next;
  } while (next);
  assert.equal(all.length, first.total);
  assert.equal(new Set(all.map((p) => `${p.seller?.slug ?? ""}/${p.slug}`)).size, all.length, "nothing twice");
  assert.ok(first.facets.categories.length > 0);
  const buyable = all.filter((p) => p.buyable);
  assert.ok(buyable.length > 0, "something can be bought");
  assert.equal(all.findIndex((p) => !p.buyable), buyable.length, "what can be bought comes first");
  assert.ok(all.every((p) => p.buyable ? p.price > 0 && p.note === null : p.note !== null && (p.seller || p.price === null)), "a price only where the website shows one");
  // Against the website's own cart check, 50 lines at a time.
  const plain = all.filter((p) => !p.hasOptions && !p.from);
  for (let i = 0; i < plain.length; i += 50) {
    const part = plain.slice(i, i + 50);
    const checks = (await cust.expect(200, "POST", "/api/cart/check", { lines: part.map((p) => ({ id: p.lineId, qty: 1 })) })).lines;
    part.forEach((p, n) => {
      assert.equal(checks[n].state === "ok", p.buyable, `${p.lineId}: website ${checks[n].state}, app buyable=${p.buyable}`);
      if (p.buyable) assert.equal(checks[n].price, p.price, `${p.lineId}: same price`);
      if (p.note === "Coming soon") assert.equal(checks[n].state, "coming_soon", p.lineId);
    });
  }
  const cheap = (await app.expect(200, "GET", "/products?sort=price-asc")).products.filter((p) => p.buyable).map((p) => p.price);
  assert.deepEqual(cheap, [...cheap].sort((a, b) => a - b));
  const dept = first.facets.categories[0];
  assert.equal((await app.expect(200, "GET", `/products?category=${dept.value}`)).total, dept.count, "the count shown is the count found");
  const found = await app.expect(200, "GET", "/products?q=body%20cover");
  assert.ok(found.products.some((p) => p.slug === HOUSE), "search finds the body cover");
  const forSwift = await app.expect(200, "GET", "/products?q=swift%20car%20cover&car=thar");
  assert.equal(forSwift.car.slug, "swift", "and says which car the results were checked for");
  assert.equal(forSwift.products.find((p) => p.slug === HOUSE)?.fits, true, "a car's name finds what fits it");
  assert.equal(forSwift.facets.categories.reduce((n, c) => n + c.count, 0), forSwift.total, "filter counts are of what was found");
  assert.equal((await app.expect(200, "GET", "/products?q=zzzznothing")).total, 0);
  assert.equal((await app.raw("GET", "/products?cursor=abc")).status, 400);
});

await step("app: product pages for Riderzpro's and a seller's product; photos come at the phone's width", async () => {
  const { product } = await app.expect(200, "GET", `/products/${HOUSE}?car=thar`);
  assert.equal(product.title.length > 0 && product.buyable, true);
  assert.equal(product.price, (await cartCheck(1)).price);
  assert.ok(product.shareUrl.endsWith(`/products/${HOUSE}`));
  assert.ok(["yes", "no", "unknown"].includes(product.fitment.answer));
  const { product: theirs } = await app.expect(200, "GET", `/sellers/${APP_SELLER}/products/${ctx.product.slug}`);
  assert.equal(theirs.seller.slug, APP_SELLER);
  assert.equal(theirs.lineId, `vendor:${ctx.product.slug}`);
  assert.equal(theirs.price, (await cartCheck(1, theirs.lineId)).price);
  assert.equal((await app.raw("GET", "/products/no-such-product-e2e")).status, 404);
  assert.equal((await app.raw("GET", `/sellers/no-such-seller/products/${ctx.product.slug}`)).status, 404);
  assert.ok(theirs.image.url.includes("{w}"));
  const photo = await fetch(BASE + theirs.image.url.replace("{w}", "420"));
  assert.equal(photo.status, 200);
  assert.match(photo.headers.get("content-type"), /^image\//);
});

await step("app: signing in gives a token and no cookie; tokens and website cookies never work in each other's place", async () => {
  const from = logLines();
  await app.expect(200, "POST", "/auth/code/send", { identifier: appMobile });
  const code = await codeFor(appMobile, from);
  assert.equal((await app.raw("POST", "/auth/code/verify", { identifier: appMobile, code: code === "000000" ? "111111" : "000000" })).status, 400);
  const r = await app.raw("POST", "/auth/code/verify", { identifier: appMobile, code });
  assert.equal(r.status, 200, r.text.slice(0, 200));
  assert.equal(r.json.created, true);
  assert.equal(r.headers.getSetCookie().length, 0, "no cookie");
  app.token = r.json.token;
  assert.equal((await app.expect(200, "GET", "/me")).customer.mobile, appMobile);

  const cookie = [...cust.jar].map(([k, v]) => `${k}=${v}`).join("; ");
  const webToken = cust.jar.get("rzp_customer");
  assert.ok(webToken, "the website customer is signed in");
  const guest = phone("app-guest");
  assert.equal((await guest.raw("GET", "/me")).status, 401);
  assert.equal((await guest.raw("GET", "/me", undefined, { cookie })).status, 401, "a website cookie on an app route");
  assert.equal((await guest.raw("GET", "/me", undefined, { authorization: `Bearer ${webToken}` })).status, 401, "a website session as a token");
  const web = (path, headers) => fetch(BASE + path, { headers, redirect: "manual" });
  const bearer = { authorization: `Bearer ${app.token}` };
  assert.equal((await (await web("/api/account/me", { cookie: `rzp_customer=${app.token}` })).json()).customer, null, "an app token as a cookie");
  assert.equal((await (await web("/api/account/me", bearer)).json()).customer, null, "an app token on the website's routes");
  // The admin area is open in development, so an app token there is checked by hand (ADMIN_USER set).
  assert.ok([401, 403].includes((await web("/api/vendor/orders", bearer)).status), "the seller portal refuses it");
});

await step("app: Continue with Google opens or joins the account, once per token, and refuses every token that isn't Google's for us", async () => {
  const g = phone("app-google");
  assert.equal((await g.expect(200, "GET", "/config")).config.signIn.google, GOOGLE_ID);
  const start = async () => (await g.expect(200, "POST", "/auth/google/start")).nonce;
  const send = (idToken, nonce) => g.raw("POST", "/auth/google", { idToken, nonce });
  const email = `app.${RUN}@example.test`;

  // Somebody opened an account with this email and never proved it: Google's proof takes it over.
  const squatter = client("google-squatter");
  await squatter.expect(201, "POST", "/api/account/password/sign-up", { name: "Not Them", identifier: email, password: "first-pass-1" });
  const theirs = (await squatter.expect(200, "GET", "/api/account/me")).customer.id;
  const { link } = await admin.expect(201, "POST", `/api/admin/customers/${theirs}/password-link`, { checked: true });

  const nonce = await start();
  const stranger = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
  const bad = {
    "a signature that isn't Google's": googleToken({ email, nonce }, stranger),
    "another app's token": googleToken({ email, nonce, aud: "other.apps.googleusercontent.com" }),
    "another issuer": googleToken({ email, nonce, iss: "https://evil.example" }),
    "an old token": googleToken({ email, nonce, exp: Math.floor(Date.now() / 1000) - 3600 }),
    "an unverified email": googleToken({ email, nonce, email_verified: false }),
    "a token for another sign-in": googleToken({ email, nonce: "other" }),
    "garbage": "a.b.c",
  };
  for (const [what, idToken] of Object.entries(bad)) {
    const r = await send(idToken, nonce);
    assert.equal(r.status, 400, what);
    assert.equal(r.json.error, "google_refused", what);
  }
  assert.equal((await send(googleToken({ email, nonce: "made-up" }), "made-up")).status, 400, "a nonce we never made");
  assert.equal((await squatter.expect(200, "GET", "/api/account/me")).customer.id, theirs, "none of those touched the account");

  const good = googleToken({ email: email.toUpperCase(), name: "App Google", nonce });
  const r = await send(good, nonce);
  assert.equal(r.status, 200, r.text.slice(0, 200));
  assert.equal(r.headers.getSetCookie().length, 0, "no cookie");
  assert.deepEqual([r.json.created, r.json.customer.id, r.json.customer.emailVerified, r.json.customer.hasPassword], [false, theirs, true, false]);
  assert.equal((await squatter.expect(200, "GET", "/api/account/me")).customer, null, "the first session is signed out");
  assert.equal((await client("google-sq2").call("POST", "/api/account/password/sign-in", { identifier: email, password: "first-pass-1" })).status, 401, "the old password is gone");
  assert.equal((await client("google-sq3").call("POST", "/api/account/password/link", { token: link.split("#")[1], password: "second-pass-1" })).status, 410, "a password link made before is gone");
  assert.equal((await send(good, nonce)).status, 400, "the same token a second time");

  // The account made on the website, and a new one.
  const same = await start();
  assert.equal((await send(googleToken({ email: ctx.googleWeb.email, nonce: same }), same)).json.customer.id, ctx.googleWeb.id);
  const fresh = await start();
  const first = await send(googleToken({ email: `new.${RUN}@example.test`, nonce: fresh }), fresh);
  assert.deepEqual([first.json.created, first.json.customer.name], [true, null]);
  g.token = first.json.token;
  assert.equal((await g.expect(200, "GET", "/me")).customer.email, `new.${RUN}@example.test`);
});

await step("app: name, car, addresses, contact, password, messages; the saved list is shared with the website", async () => {
  assert.equal((await app.expect(200, "PATCH", "/me", { name: "App Buyer" })).customer.name, "App Buyer");
  const car = { brandSlug: "mahindra", modelSlug: "thar", variant: "LX 4x4 Diesel", year: 2023, label: "2023 Mahindra Thar" };
  await app.expect(200, "PUT", "/me/car", { car });
  assert.equal((await app.expect(200, "GET", "/me")).customer.car.modelSlug, "thar");
  const a = { label: "Home", name: appWho.name, mobile: appMobile, address: appWho.address, city: appWho.city, state: appWho.state, pincode: appWho.pincode, isDefault: true };
  const { address } = await app.expect(201, "POST", "/me/addresses", a);
  await app.expect(200, "PUT", `/me/addresses/${address.id}`, { ...a, label: "Work" });
  assert.equal((await app.expect(200, "GET", "/me/addresses")).addresses[0].label, "Work");
  const other = phone("app-second-buyer");
  await other.signIn(mobile(62));
  assert.equal((await other.raw("DELETE", `/me/addresses/${address.id}`)).status, 404, "not someone else's address");
  await app.expect(200, "DELETE", `/me/addresses/${address.id}`);

  const email = `app${RUN}@example.test`;
  const from = logLines();
  await app.expect(200, "POST", "/me/contact/send", { identifier: email });
  assert.equal((await app.expect(200, "POST", "/me/contact/verify", { identifier: email, code: await codeFor(email, from) })).customer.emailVerified, true);

  // The website's session of the same account sees the same saved list.
  const web = client("app-on-web");
  const start = logLines();
  await web.expect(200, "POST", "/api/account/code/send", { identifier: email });
  await web.expect(200, "POST", "/api/account/code/verify", { identifier: email, code: await codeFor(email, start) });
  await app.expect(200, "PUT", "/me/wishlist", { slug: HOUSE });
  await app.expect(200, "PUT", "/me/wishlist", { slug: ctx.product.slug, seller: APP_SELLER });
  assert.equal((await app.raw("PUT", "/me/wishlist", { slug: "no-such-product-e2e" })).status, 404);
  assert.deepEqual((await app.expect(200, "GET", "/me/wishlist")).products.map((p) => p.slug).sort(), [HOUSE, ctx.product.slug].sort());
  assert.deepEqual((await web.expect(200, "GET", "/api/account/wishlist")).items.map((i) => i.slug).sort(), [HOUSE, ctx.product.slug].sort());
  await app.expect(200, "DELETE", `/me/wishlist?slug=${HOUSE}`);
  assert.equal((await web.expect(200, "GET", "/api/account/wishlist")).items.length, 1);

  await app.expect(201, "POST", "/me/tickets", { name: appWho.name, mobile: appMobile, topic: "product", body: `Does this come in black? ${RUN}` });
  assert.equal((await app.expect(200, "GET", "/me/tickets")).tickets.length, 1);

  const old = app.token;
  const set = await app.expect(200, "PUT", "/me/password", { next: "app-pass-word-1" });
  assert.equal((await app.raw("GET", "/me")).status, 401, "a new password ends every session");
  app.token = set.token;
  assert.notEqual(old, app.token);
  await app.expect(200, "GET", "/me");
  assert.equal((await phone("app-pw").raw("POST", "/auth/password/sign-in", { identifier: appMobile, password: "wrong-pass-1" })).status, 401);
  const second = phone("app-pw");
  second.token = (await second.expect(200, "POST", "/auth/password/sign-in", { identifier: appMobile, password: "app-pass-word-1" })).token;
  await second.expect(200, "POST", "/auth/sign-out");
  assert.equal((await second.raw("GET", "/me")).status, 401, "that phone is signed out");
  await app.expect(200, "GET", "/me");

  // An account opened with a password, and signing out everywhere.
  const fresh = phone("app-sign-up");
  const up = await fresh.expect(201, "POST", "/auth/password/sign-up", { name: "Sign Up", identifier: mobile(64), password: "sign-up-pass-1" });
  assert.equal(up.created, true);
  assert.equal(up.customer.mobileVerified, false);
  fresh.token = up.token;
  const tablet = phone("app-sign-up");
  tablet.token = (await tablet.expect(200, "POST", "/auth/password/sign-in", { identifier: mobile(64), password: "sign-up-pass-1" })).token;
  await fresh.expect(200, "POST", "/auth/sign-out?everywhere=1");
  assert.equal((await tablet.raw("GET", "/me")).status, 401, "every phone is signed out");
  assert.equal((await fresh.raw("GET", "/me")).status, 401);
});

await step("app: the cart is priced on the server, says what can't be ordered, and is the website's cart", async () => {
  const price = (await cartCheck(1)).price;
  const { cart } = await app.expect(200, "POST", "/cart", { lines: [{ id: HOUSE, qty: 1 }, { id: HOUSE, qty: 1 }] });
  assert.equal(cart.lines.length, 1, "one line per product");
  assert.equal(cart.lines[0].qty, 2);
  assert.equal(cart.totals.items, price * 2);
  assert.equal(cart.totals.delivery, price * 2 >= 2000 ? 0 : 149);
  assert.equal(cart.totals.total, cart.totals.items + cart.totals.delivery);
  assert.equal(cart.ready, true);
  const mixed = (await app.expect(200, "POST", "/cart", { lines: [{ id: HOUSE, qty: 1 }, { id: "no-such-product-e2e", qty: 1 }] })).cart;
  assert.equal(mixed.ready, false);
  assert.equal(mixed.lines[1].state, "gone");
  assert.equal(mixed.totals.items, price, "what can't be ordered isn't counted");
  assert.equal((await app.expect(200, "POST", "/cart", { lines: [] })).cart.ready, false);

  const saved = (await app.expect(200, "PUT", "/me/cart", { lines: [{ id: HOUSE, qty: 2 }, { id: `vendor:${ctx.product.slug}`, qty: 1 }] })).cart;
  assert.equal(saved.lines[1].seller.slug, APP_SELLER);
  assert.deepEqual((await app.expect(200, "GET", "/me/cart")).cart, saved);
  const web = client("app-on-web-cart");
  await web.expect(200, "POST", "/api/account/password/sign-in", { identifier: appMobile, password: "app-pass-word-1" });
  const lines = (await web.expect(200, "GET", "/api/account/cart")).lines;
  assert.deepEqual(lines.map((l) => [l.id, l.qty]), [[HOUSE, 2], [`vendor:${ctx.product.slug}`, 1]]);
  assert.ok(lines[1].href.startsWith(`/sellers/${APP_SELLER}/`) && lines.every((l) => l.name && l.price > 0), "in the website's own form");
  await web.expect(200, "PUT", "/api/account/cart", { lines });
  assert.deepEqual((await app.expect(200, "GET", "/me/cart")).cart.lines.map((l) => l.qty), [2, 1], "and back");
});

await step("delivery charge: the owner sets it, 0 is free on every order, and the website, app and orders follow", async () => {
  const buyer = client("delivery-buyer");
  const who = { name: "Delivery Buyer", mobile: mobile(70), address: "14 MG Road, Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" };
  await buyer.expect(201, "POST", "/api/account/password/sign-up", { name: who.name, identifier: who.mobile, password: "free-delivery-1" });
  const set = (body, status = 200) => admin.expect(status, "PUT", "/api/admin/settings/delivery", body);
  const lines = [{ id: `vendor:${ctx.product.slug}`, qty: 1, install: false }];
  const check = async () => buyer.expect(200, "POST", "/api/cart/check", { lines: lines.map(({ id, qty }) => ({ id, qty })) });
  const price = (await check()).lines[0].price;
  const order = (expectedTotal) => buyer.call("POST", "/api/orders", { customer: who, lines, paymentMethod: "cod", expectedTotal });
  const page = async (path) => shown((await client("delivery-visitor").call("GET", path)).text).replaceAll("&#x27;", "'");
  for (const bad of [{ freeOver: -1, fee: 149 }, { freeOver: 9.5, fee: 149 }, { freeOver: "", fee: 149 }, { fee: 149 }, { freeOver: 999, fee: 0 }, { freeOver: 999, fee: 5001 }]) await set(bad, 400);
  try {
    // Free from exactly this price, then from one rupee more.
    await set({ freeOver: price, fee: 80 });
    assert.deepEqual((await check()).delivery, { freeOver: price, fee: 80 });
    const atLimit = await order(price);
    assert.equal(atLimit.status, 201, atLimit.text);
    await set({ freeOver: price + 1, fee: 80 });
    const stale = await order(price);
    assert.equal(stale.json.error, "price_changed", "a page that still showed free delivery is refused, not charged more");
    const paid = await order(price + 80);
    assert.equal(paid.status, 201, paid.text);
    assert.equal(paid.json.order.total, price + 80);
    assert.ok((await page("/support/shipping")).includes("below that it's a flat ₹80"), "the shipping policy says it");

    await set({ freeOver: 0, fee: 80 });
    const free = await order(price);
    assert.equal(free.status, 201, free.text);
    assert.equal(free.json.order.total, price);
    for (const path of ["/", "/admin/delivery", "/support/shipping", "/faq"]) assert.ok(/free on every order|Free delivery on every order/.test(await page(path)), `${path} says delivery is free`);
    assert.equal((await app.expect(200, "GET", "/config")).config.delivery.freeOver, 1, "an amount every order reaches");
    const cart = (await app.expect(200, "POST", "/cart", { lines: lines.map(({ id, qty }) => ({ id, qty })) })).cart;
    assert.equal(cart.totals.delivery, 0);
    assert.equal(cart.totals.toFreeDelivery, 0);
    const before = (await admin.expect(200, "GET", `/api/admin/orders?q=${paid.json.order.number}`)).orders[0];
    assert.equal(before.total, price + 80, "an order already placed keeps its charge");
    // The pieces go back: later steps count on them.
    const mine = (await seller.expect(200, "GET", "/api/vendor/orders")).orders;
    for (const o of [atLimit, paid, free]) {
      const part = mine.find((x) => x.number === o.json.order.number);
      await admin.expect(200, "POST", `/api/admin/orders/${part.id}/status`, { to: "cancelled", reason: "Test order" });
    }
  } finally {
    await set({ freeOver: 2000, fee: 149 });
  }
});

await step("app: one press of Place order is one order, however often it is sent", async () => {
  const lines = [{ id: HOUSE, qty: 1, install: false }];
  const total = (await app.expect(200, "POST", "/cart", { lines })).cart.totals.total;
  const body = { customer: appWho, lines, paymentMethod: "cod", expectedTotal: total };
  const key = requestId();
  const send = (b = body, k = key, who = app) => who.raw("POST", "/orders", b, k ? { "idempotency-key": k } : {});
  const count = async () => (await app.expect(200, "GET", "/me/orders")).orders.length;
  assert.equal((await send(body, null)).status, 400, "a key is needed");
  assert.equal((await send(body, key, phone("app-no-one"))).status, 401, "signed in, for every payment method");
  const { expectedTotal: _t, ...noTotal } = body;
  assert.equal((await send(noTotal)).status, 400, "the app says which total it showed");
  const stale = await send({ ...body, expectedTotal: total - 1 });
  assert.equal(stale.json.error, "price_changed");
  assert.equal(await count(), 0);

  // The same press five times at once, then once more.
  const answers = await Promise.all(Array.from({ length: 5 }, () => send()));
  assert.ok(answers.every((r) => r.status === 200 || r.status === 201), answers.map((r) => `${r.status} ${r.text.slice(0, 120)}`).join(" | "));
  assert.equal(answers.filter((r) => r.status === 201).length, 1, "placed once");
  assert.equal(new Set(answers.map((r) => r.json.order.number)).size, 1);
  const again = await send();
  assert.equal(again.json.repeated, true);
  assert.equal(await count(), 1);
  const what = (k) => app.expect(200, "GET", "/orders", undefined, { "idempotency-key": k });
  assert.equal((await what(key)).order.number, again.json.order.number, "a press can be looked up afterwards");
  assert.equal((await what(requestId())).order, null);
  const other = await send({ ...body, customer: { ...appWho, city: "Mysuru" } });
  assert.equal(other.status, 409);
  assert.equal(other.json.error, "key_reused");
  ctx.appOrder = again.json.order.number;

  // Another customer may use the same key for their own order, and can't see this one.
  const stranger = phone("app-stranger!");
  await stranger.signIn(mobile(63));
  assert.equal((await stranger.expect(200, "GET", "/orders", undefined, { "idempotency-key": key })).order, null);
  assert.equal((await stranger.raw("POST", "/geo/reverse", { lat: 200, lng: 77 })).status, 400);
  assert.equal((await phone("app-no-one").raw("POST", "/geo/reverse", { lat: 12.97, lng: 77.64 })).status, 401);
  assert.equal((await stranger.raw("GET", `/me/orders/${ctx.appOrder}`)).status, 404);
  assert.equal((await stranger.raw("GET", `/me/orders/${ctx.appOrder}/tracking`)).status, 404);
  assert.equal((await stranger.raw("GET", `/me/orders/${ctx.appOrder}/invoice`)).status, 404);
});

await step("app: paying online; a repeat before paying reopens the same payment, a repeat after it says paid", async () => {
  const lines = [{ id: HOUSE, qty: 1, install: false }];
  const total = (await app.expect(200, "POST", "/cart", { lines })).cart.totals.total;
  const body = { customer: appWho, lines, paymentMethod: "online", expectedTotal: total };
  const key = { "idempotency-key": requestId() };
  const r = await app.expect(201, "POST", "/orders", body, key);
  assert.equal(r.payment.amountPaise, total * 100);
  assert.ok(!JSON.stringify(r).includes(KEY_SECRET), "the secret stays on the server");
  const retry = await app.expect(200, "POST", "/orders", body, key);
  assert.equal(retry.order.number, r.order.number);
  assert.equal(retry.payment.razorpayOrderId, r.payment.razorpayOrderId, "the same payment");
  const rp = r.payment.razorpayOrderId;
  const pid = `pay_${alnum(14)}`;
  mock.payments[pid] = { id: pid, entity: "payment", order_id: rp, amount: r.payment.amountPaise, currency: "INR", status: "captured", method: "upi", captured: true };
  mock.orderPayments[rp] = [mock.payments[pid]];
  const sign = (secret) => createHmac("sha256", secret).update(`${rp}|${pid}`).digest("hex");
  assert.equal((await app.raw("POST", "/payments/verify", { razorpay_order_id: rp, razorpay_payment_id: pid, razorpay_signature: sign("not the secret") })).status, 400);
  const v = await app.expect(200, "POST", "/payments/verify", { razorpay_order_id: rp, razorpay_payment_id: pid, razorpay_signature: sign(KEY_SECRET) });
  assert.equal(v.order.paymentStatus, "paid");
  const after = await app.expect(200, "POST", "/orders", body, key);
  assert.equal(after.paid, true);
  assert.equal(after.payment, null, "nothing to pay twice");
  const { order } = await app.expect(200, "GET", `/me/orders/${r.order.number}`);
  assert.equal(order.payment.status, "paid");
});

await step("app: paying by UPI: the link carries the exact amount, the screenshot is sent from the phone, the team approves it", async () => {
  const lines = [{ id: HOUSE, qty: 1, install: false }];
  const total = (await app.expect(200, "POST", "/cart", { lines })).cart.totals.total;
  const body = { customer: appWho, lines, paymentMethod: "upi", expectedTotal: total };
  const key = { "idempotency-key": requestId() };
  const r = await app.expect(201, "POST", "/orders", body, key);
  assert.deepEqual([r.payment, r.paid, r.upi], [null, false, true]);
  const { number } = r.order;
  assert.equal((await app.expect(200, "POST", "/orders", body, key)).order.number, number);
  // Changing the order after the app's warning gives up the waiting one; without it, it stands.
  const spare = { "idempotency-key": requestId() };
  await app.expect(201, "POST", "/orders", body, spare);
  assert.equal((await app.expect(200, "DELETE", "/orders", undefined, spare)).order.status, "placed");
  assert.equal((await app.expect(200, "DELETE", "/orders?upi=1", undefined, spare)).order.status, "cancelled");
  const page = async () => (await app.expect(200, "GET", `/me/orders/${number}`)).order;
  const { upiPayment: u } = await page();
  assert.deepEqual([u.status, u.amount, u.canSend, u.payee], ["waiting", total, true, "INDUS ENTERPRISES"]);
  const link = new URL(u.link).searchParams;
  assert.deepEqual([link.get("pa"), link.get("am"), link.get("tn")], [u.id, `${total}.00`, number]);
  assert.ok(u.qr.startsWith("data:image/png;base64,"));
  assert.equal((await app.expect(200, "GET", "/me/orders")).orders.find((o) => o.number === number).upi, "waiting");
  const send = async (token, bytes = PNG) => {
    const f = new FormData();
    f.set("file", new Blob([bytes], { type: "image/jpeg" }), "payment.jpg");
    f.set("reference", "5123 5678 9012");
    const res = await fetch(`${BASE}/api/app/v1/me/orders/${number}/upi`, { method: "POST", headers: { "X-Riderzpro-App": "android/1.0.2", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: f });
    return { status: res.status, json: await res.json() };
  };
  assert.equal((await send(null)).status, 401);
  assert.equal((await send(app.token, PDF)).status, 415);
  const sent = await send(app.token);
  assert.deepEqual([sent.status, sent.json.upi.status, sent.json.upi.link, sent.json.upi.qr], [201, "submitted", null, null], "nothing to pay again");
  assert.equal((await send(app.token)).status, 409);
  const o = (await admin.expect(200, "GET", `/api/admin/orders?q=${number}`)).orders[0];
  const proofId = (await admin.expect(200, "GET", `/admin/orders/${o.id}`)).match(/upf_[A-Za-z0-9_-]{22}/)[0];
  await admin.expect(200, "POST", `/api/admin/orders/${o.id}/upi`, { proofId, approve: false, reason: "The amount can't be read" });
  assert.deepEqual([(await page()).upiPayment.status, (await page()).upiPayment.reason], ["rejected", "The amount can't be read"]);
  assert.equal((await send(app.token)).status, 201);
  const again = (await admin.expect(200, "GET", `/admin/orders/${o.id}`)).match(/upf_[A-Za-z0-9_-]{22}/g).find((x) => x !== proofId);
  await admin.expect(200, "POST", `/api/admin/orders/${o.id}/upi`, { proofId: again, approve: true });
  const done = await page();
  assert.deepEqual([done.status, done.payment.status, done.upiPayment.status], ["confirmed", "paid", "approved"]);
  assert.match(done.payment.label, /^Paid by UPI on /);
  await admin.expect(200, "POST", `/api/admin/orders/${o.id}/order-status`, { to: "cancelled" });
  await admin.expect(200, "POST", `/api/admin/orders/${o.id}/refund`, { amount: null, reason: "Test order" });
});

await step("app: order page, tracking and order receipt; a cancelled order's key does not order again", async () => {
  const { order } = await app.expect(200, "GET", `/me/orders/${ctx.appOrder}`);
  assert.equal(order.parts[0].items[0].product.slug, HOUSE);
  assert.match(order.payment.label, /Cash on delivery/);
  assert.equal((await app.expect(200, "GET", `/me/orders/${ctx.appOrder}/tracking`)).tracking.live, false);
  assert.equal((await app.expect(200, "GET", `/me/orders/${ctx.appOrder}/invoice`)).state, "pending");
  const row = (await admin.expect(200, "GET", `/api/admin/orders?q=${ctx.appOrder}`)).orders[0];
  await admin.expect(200, "POST", `/api/admin/orders/${row.id}/order-status`, { to: "confirmed" });
  const waiting = await app.expect(200, "GET", `/me/orders/${ctx.appOrder}/invoice`);
  assert.equal(waiting.state, "pending", "confirmed, not delivered: no bill yet");
  assert.ok(!waiting.receipt && waiting.bills.every((b) => !b.receipt && !b.invoice));
  await admin.expect(200, "POST", `/api/admin/orders/${row.id}/own-part`, { to: "delivered" });
  const issued = await app.expect(200, "GET", `/me/orders/${ctx.appOrder}/invoice`);
  // Not registered for GST: an app from before receipts reads "none", a newer one the receipt.
  assert.equal(issued.state, "none");
  assert.equal(issued.receipt.total, order.total);
  assert.ok(!/gst|hsn|tax/i.test(JSON.stringify(issued)));
  assert.equal((await app.expect(200, "GET", "/config")).config.gst, false);
  assert.equal((await app.expect(200, "GET", `/me/orders/${ctx.appOrder}`)).order.bill, "receipt");
  const done = (await app.expect(200, "GET", `/me/orders/${ctx.appOrder}`)).order;
  assert.equal(done.status, "completed");
  assert.ok(done.reviews.some((r) => r.productSlug === HOUSE && !r.reviewed));
  await app.expect(201, "POST", "/me/reviews", { orderNumber: ctx.appOrder, productSlug: HOUSE, rating: 5, body: "Fits well and arrived quickly.", name: "App Buyer" });
  assert.ok((await app.expect(200, "GET", `/me/orders/${ctx.appOrder}`)).order.reviews.some((r) => r.productSlug === HOUSE && r.reviewed));

  const lines = [{ id: HOUSE, qty: 1, install: false }];
  const total = (await app.expect(200, "POST", "/cart", { lines })).cart.totals.total;
  const body = { customer: appWho, lines, paymentMethod: "online", expectedTotal: total };
  const key = { "idempotency-key": requestId() };
  const unpaid = await app.expect(201, "POST", "/orders", body, key);
  const u = (await admin.expect(200, "GET", `/api/admin/orders?q=${unpaid.order.number}`)).orders[0];
  await admin.expect(200, "POST", `/api/admin/orders/${u.id}/order-status`, { to: "cancelled" });
  const late = await app.raw("POST", "/orders", body, key);
  assert.equal(late.status, 409);
  assert.equal(late.json.error, "order_expired");
});

await step("app: choosing cash after an unpaid online order frees that order first, even for the last piece", async () => {
  const buyer = phone("app-switch");
  await buyer.signIn(mobile(67));
  const setStock = async (stock) => {
    await admin.expect(200, "PUT", `/api/admin/products/${HOUSE}`, { price: ctx.house.price, mrp: ctx.house.mrp, stock, status: "live" });
    await sleep(1100);
  };
  const stock = async () => (await admin.expect(200, "GET", `/api/admin/products?q=${HOUSE}`)).rows.find((r) => r.slug === HOUSE).stock;
  const code = `SWITCH${RUN}`;
  await admin.expect(201, "POST", "/api/admin/coupons", { code, title: "Once", kind: "flat", value: 50, minOrder: 1, usageLimit: 1, perCustomer: 1, public: false });
  const lines = [{ id: HOUSE, qty: 1, install: false }, { id: `vendor:${ctx.product.slug}`, qty: 1, install: false }];
  const once = () => ({ "idempotency-key": requestId() });
  const place = (paymentMethod, total, key, couponCode) =>
    buyer.raw("POST", "/orders", { customer: { ...appWho, mobile: mobile(67) }, lines, paymentMethod, expectedTotal: total, ...(couponCode ? { couponCode } : {}) }, key);
  const online = async (total, couponCode) => {
    const key = once();
    const r = await place("online", total, key, couponCode);
    assert.equal(r.status, 201, r.text.slice(0, 300));
    return { key, number: r.json.order.number, rp: r.json.payment.razorpayOrderId, paise: r.json.payment.amountPaise };
  };
  const giveUp = (key, who = buyer) => who.raw("DELETE", "/orders", undefined, key);
  const payment = (o, status, more = {}) => ({ id: `pay_${alnum(14)}`, entity: "payment", order_id: o.rp, amount: o.paise, currency: "INR", status, method: "upi", ...more });
  try {
    await setStock(1);
    const full = (await buyer.expect(200, "POST", "/cart", { lines })).cart.totals.total;
    const total = (await buyer.expect(200, "POST", "/coupons/check", { code, lines })).coupon.total;
    const first = await online(total, code);
    assert.equal(await stock(), 0);

    // Their own order holds the last piece and the coupon's only use: neither is "gone" for them, and both are for others.
    assert.equal((await buyer.expect(200, "POST", "/cart", { lines })).cart.ready, false);
    assert.equal((await buyer.expect(200, "POST", "/cart", { lines }, first.key)).cart.ready, true);
    assert.equal((await buyer.expect(200, "POST", "/cart", { lines: [{ ...lines[0], qty: 2 }] }, first.key)).cart.lines[0].left, 1);
    assert.equal((await buyer.expect(200, "POST", "/coupons/check", { code, lines }, first.key)).coupon.total, total);
    const stranger = phone("app-switch-other");
    await stranger.signIn(mobile(68));
    assert.equal((await stranger.expect(200, "POST", "/cart", { lines }, first.key)).cart.ready, false);
    assert.equal((await giveUp(first.key, stranger)).json.order, null, "someone else's key finds nothing");
    assert.equal((await giveUp(first.key, phone("app-no-one"))).status, 401);
    assert.equal(await stock(), 0, "and frees nothing");

    // In doubt, nothing changes: Razorpay can't be asked, or the shopper may still approve the payment.
    mock.silent = true;
    assert.equal((await giveUp(first.key)).json.error, "payment_unknown");
    mock.silent = false;
    mock.orderPayments[first.rp] = [payment(first, "created", { created_at: Math.floor(Date.now() / 1000) - 30 })];
    assert.equal((await giveUp(first.key)).json.error, "payment_open");
    mock.orderPayments[first.rp] = [payment(first, "authorized")];
    assert.equal((await giveUp(first.key)).json.error, "payment_pending");
    assert.equal(await stock(), 0);

    // Not paid: given up, however many ask at once, and the stock comes back once.
    mock.orderPayments[first.rp] = [payment(first, "failed"), payment(first, "created", { created_at: Math.floor(Date.now() / 1000) - 1200 })];
    const answers = await Promise.all(Array.from({ length: 4 }, () => giveUp(first.key)));
    assert.ok(answers.every((r) => r.status === 200 && r.json.order.status === "cancelled" && !r.json.order.paid), answers.map((r) => r.text.slice(0, 120)).join(" | "));
    assert.equal(await stock(), 1);
    await sleep(1100);
    const key = once();
    const cash = await place("cod", total, key, code);
    assert.equal(cash.status, 201, cash.text.slice(0, 300));
    assert.equal(await stock(), 0);
    const kept = await giveUp(key);
    assert.equal(kept.json.order.status, "placed", "a cash order is never given up this way");
    assert.equal(await stock(), 0);

    // It was paid after all: the order stands, and the answer says so.
    await setStock(1);
    const second = await online(full);
    mock.orderPayments[second.rp] = [payment(second, "captured")];
    const paid = await Promise.all([giveUp(second.key), giveUp(second.key)]);
    assert.ok(paid.every((r) => r.json.order.paid && r.json.order.status === "confirmed" && r.json.order.number === second.number), paid.map((r) => r.text.slice(0, 120)).join(" | "));
    assert.equal(await stock(), 0);
  } finally {
    mock.silent = false;
    await setStock(ctx.house.stock);
  }
});

await step("app: each order event reaches the customer's phones once, and nobody else's", async () => {
  const buyer = phone("app-push");
  await buyer.signIn(mobile(66));
  buyer.token = (await buyer.expect(200, "PUT", "/me/password", { next: "push-pass-word-1" })).token;
  const tokenOf = (n) => `ExponentPushToken[E2E${RUN}${n}xxxxxxxx]`;
  assert.equal((await buyer.raw("PUT", "/me/push-token", { token: "nonsense", platform: "android" })).status, 400);
  await buyer.expect(200, "PUT", "/me/push-token", { token: tokenOf("PHONE1"), platform: "android" });
  const tablet = phone("app-push-2");
  tablet.token = (await tablet.expect(200, "POST", "/auth/password/sign-in", { identifier: mobile(66), password: "push-pass-word-1" })).token;
  await tablet.expect(200, "PUT", "/me/push-token", { token: tokenOf("GONEPHONE"), platform: "ios" });
  const got = (to) => mock.pushes.filter((m) => m.to === tokenOf(to)).map((m) => m.title);
  const until = async (n) => { for (let i = 0; i < 40 && got("PHONE1").length < n; i++) await sleep(100); await sleep(300); return got("PHONE1"); };

  const lines = [{ id: HOUSE, qty: 1, install: false }, { id: `vendor:${ctx.product.slug}`, qty: 1, install: false }];
  const total = (await buyer.expect(200, "POST", "/cart", { lines })).cart.totals.total;
  const order = async () => (await buyer.expect(201, "POST", "/orders", { customer: { ...appWho, mobile: mobile(66) }, lines, paymentMethod: "cod", expectedTotal: total }, { "idempotency-key": requestId() })).order.number;
  const number = await order();
  const row = (await admin.expect(200, "GET", `/api/admin/orders?q=${number}`)).orders[0];
  await admin.expect(200, "POST", `/api/admin/orders/${row.id}/order-status`, { to: "confirmed" });
  assert.deepEqual(await until(1), ["Order confirmed"]);
  const part = (await seller.expect(200, "GET", "/api/vendor/orders")).orders.find((x) => x.number === number);
  for (const body of [{ to: "accepted" }, { to: "packed" }, { to: "shipped", courier: "Delhivery", trackingNumber: `PUSH${RUN}` }]) await seller.expect(200, "POST", `/api/vendor/orders/${part.id}/status`, body);
  assert.deepEqual(await until(2), ["Order confirmed", "On its way"], "packing is not news");
  await seller.expect(200, "POST", `/api/vendor/orders/${part.id}/status`, { to: "delivered" });
  await until(3);
  const status = (await admin.expect(200, "GET", `/api/admin/orders?q=${number}`)).orders[0].status;
  if (status !== "completed") await admin.expect(200, "POST", `/api/admin/orders/${row.id}/order-status`, { to: "completed" });
  assert.deepEqual(await until(4), ["Order confirmed", "On its way", "Delivered", "Delivered"], "the seller's part, then Riderzpro's");
  const texts = mock.pushes.filter((m) => m.to === tokenOf("PHONE1"));
  assert.ok(texts.every((m) => m.body.includes(number) && m.data.url === `/orders/${number}` && !m.body.includes(appWho.name) && !m.body.includes("MG Road")), "the number, and nothing private");
  assert.equal(got("GONEPHONE").length, 1, "a phone that is gone is not tried again");

  // One cancelled order is one message, though it has two parts.
  const second = await order();
  const o2 = (await admin.expect(200, "GET", `/api/admin/orders?q=${second}`)).orders[0];
  const p2 = (await seller.expect(200, "GET", "/api/vendor/orders")).orders.find((x) => x.number === second);
  await admin.expect(200, "POST", `/api/admin/orders/${p2.id}/status`, { to: "cancelled", reason: "Test" });
  await until(5);
  await admin.expect(200, "POST", `/api/admin/orders/${o2.id}/order-status`, { to: "cancelled" });
  await sleep(800);
  assert.ok(got("PHONE1").filter((t) => t === "Order cancelled").length <= 2);

  const before = got("PHONE1").length;
  await buyer.expect(200, "DELETE", "/me/push-token");
  const third = await order();
  const o3 = (await admin.expect(200, "GET", `/api/admin/orders?q=${third}`)).orders[0];
  await admin.expect(200, "POST", `/api/admin/orders/${o3.id}/order-status`, { to: "confirmed" });
  await sleep(800);
  assert.equal(got("PHONE1").length, before, "switched off");
  const { help } = await buyer.expect(200, "GET", "/help");
  assert.ok(help.faq.length > 0 && help.policies.every((p) => p.url.startsWith("https://")) && help.topics.length > 0);
  assert.equal((await fetch(`${BASE}/.well-known/assetlinks.json`)).status, 404, "no certificate set: links stay with the website");
});

await step("app: coupons; the home screen follows Admin → App home", async () => {
  const code = `APP${RUN}`;
  await admin.expect(201, "POST", "/api/admin/coupons", { code, title: "App offer", kind: "flat", value: 50, minOrder: 1, perCustomer: 1, public: true });
  const lines = [{ id: HOUSE, qty: 1, install: false }];
  const total = (await app.expect(200, "POST", "/cart", { lines })).cart.totals.total;
  const { coupon } = await app.expect(200, "POST", "/coupons/check", { code, lines, mobile: appMobile });
  assert.equal(coupon.discount, 50);
  assert.equal(coupon.total, total - 50);
  assert.ok((await app.expect(200, "GET", "/offers")).offers.some((o) => o.code === code));

  const types = async (path = "/home") => (await app.expect(200, "GET", path)).sections.map((s) => s.id ?? s.type);
  const usual = await types("/home?car=thar");
  assert.ok(["banners", "covers", "categories", "fits", "ready", "offers"].every((t) => usual.includes(t)), usual.join(", "));
  assert.ok(!(await types()).includes("fits"), "no car, no row for it");
  const put = (body) => admin.expect(200, "PUT", "/api/admin/settings/app-home", body);
  try {
    await put({ sections: [{ id: "ready", on: true }, { id: "banners", on: false }], notice: "Closed on 26 January" });
    const now = await types();
    assert.equal(now[0], "ready");
    assert.ok(!now.includes("banners") && now.includes("categories"), "sections not named stay, at the end");
    assert.equal((await app.expect(200, "GET", "/config")).config.notice, "Closed on 26 January");
    assert.equal((await admin.call("GET", "/admin/app-home")).status, 200);
  } finally {
    await put({ sections: [], notice: null });
  }
  assert.equal((await types())[0], "banners");
});

await step("app: crash reports and counts reach Admin → App health, with nothing about who", async () => {
  const p = phone("app-health");
  const crash = { message: `TypeError: E2E ${RUN} for asha.rao@example.com, 98765 43210`, stack: "at Cart (index:1:2)", screen: "/cart" };
  for (let i = 0; i < 3; i++) await p.expect(201, "POST", "/health/crash", crash);
  assert.equal((await p.raw("POST", "/health/usage", { counts: { stolen_name: 1 } })).status, 400);
  await p.expect(201, "POST", "/health/usage", { counts: { open: 2, add: 1 } });
  const page = (await admin.call("GET", "/admin/app-health")).text;
  assert.ok(page.includes(`E2E ${RUN} for [email], [number]`), "the fault, without the person");
  assert.ok(!page.includes("asha.rao@example.com") && !page.includes("98765 43210"));
});

await step("app: deleting the account signs the phone out and keeps the orders", async () => {
  assert.equal((await app.raw("DELETE", "/me", {})).status, 400, "it has to be confirmed");
  await app.expect(200, "DELETE", "/me", { confirm: "DELETE" });
  assert.equal((await app.raw("GET", "/me")).status, 401);
  assert.equal((await admin.expect(200, "GET", `/api/admin/orders?q=${ctx.appOrder}`)).orders.length, 1);
});

/* ------------------------------------------------- WhatsApp forms are saved too */

await step("warranty: a product bought anywhere is registered once; only a yes to offers gets the coupon and the list", async () => {
  // Who may NOT open the admin side can't be asked here: without ADMIN_USER, development lets everybody in as the owner.
  const guest = client("warranty-guest");
  const day = (back) => new Date(Date.now() + 5.5 * 3600e3 - back * 86400e3).toISOString().slice(0, 10);
  const phoneNo = `98${RUN}21`.slice(0, 10);
  const other = `97${RUN}22`.slice(0, 10);
  const one = { name: `=Cover ${RUN}`, mobile: phoneNo, product: "car_cover", vehicle: "Hyundai Creta", boughtFrom: "meesho", orderRef: "M-1", boughtOn: day(3), terms: true, offers: false };
  const send = (body, status = 201) => guest.expect(status, "POST", "/api/warranty", body);
  const code = `WARR${RUN}`;
  await admin.expect(201, "POST", "/api/admin/coupons", { code, title: "Thank you", kind: "flat", value: 100, minOrder: 499 });
  const set = (body) => admin.call("PUT", "/api/admin/settings/warranty", body);
  try {
    assert.equal((await set({ coverMonths: null, couponCode: null })).status, 200);
    const before = (await send({ ...one, vehicle: "Before A Period" })).registration;
    assert.equal(before.until, null, "no period is promised before one is set");
    assert.equal((await set({ coverMonths: 6, couponCode: "NOSUCHCODE" })).status, 400);
    assert.equal((await set({ coverMonths: 0, couponCode: null })).status, 400);
    assert.equal((await set({ coverMonths: 6, couponCode: code })).status, 200);
    assert.ok((await guest.call("GET", "/warranty?from=meesho")).text.includes("6 months"));

    for (const bad of [{ mobile: "12345" }, { boughtOn: day(-2) }, { boughtOn: "2026-02-30" }, { boughtOn: "2015-01-01" }, { boughtFrom: "elsewhere" }, { product: "other" }, { vehicle: "" }, { terms: false }]) {
      assert.equal((await guest.call("POST", "/api/warranty", { ...one, ...bad })).status, 400, JSON.stringify(bad));
    }
    const first = (await send(one)).registration;
    assert.match(first.number, /^REG-[A-Z2-9]{8}$/);
    assert.ok(first.until > day(-170) && first.until < day(-190), first.until);
    assert.deepEqual([first.offers, first.coupon], [false, null], "no coupon without a yes");
    const again = (await send({ ...one, vehicle: "hyundai creta", offers: true })).registration;
    assert.equal(again.number, first.number, "the same purchase is one registration");
    assert.deepEqual(again.coupon, { code, offer: "₹100 off", minOrder: 499 });
    await send(one);
    await send({ ...one, mobile: other, name: `Quiet ${RUN}` });

    const list = async () => (await admin.call("GET", "/api/admin/warranty/export")).text;
    const csv = await list();
    assert.ok(csv.includes(`91${phoneNo}`), "leaving the box empty later doesn't take the yes back");
    assert.ok(csv.includes(`"'=Cover ${RUN}"`), "a name can't run as a formula");
    assert.ok(!csv.includes(other), "nobody who didn't agree");

    const page = (await admin.call("GET", `/admin/warranty?q=${phoneNo}`)).text;
    assert.ok(page.includes(first.number) && page.includes(before.number) && !page.includes(other));
    const id = /war_[A-Za-z0-9_-]+/.exec((await admin.call("GET", `/admin/warranty?q=${first.number}`)).text)[0];
    await admin.expect(200, "POST", `/api/admin/warranty/${id}`, { action: "stop_offers" });
    assert.ok(!(await list()).includes(phoneNo), "stopped");
    await send(one);
    assert.ok(!(await list()).includes(phoneNo), "and stays stopped without a new yes");
    await admin.expect(200, "POST", `/api/admin/warranty/${id}`, { action: "remove" });
    assert.equal((await admin.call("POST", `/api/admin/warranty/${id}`, { action: "remove" })).status, 404);
    assert.equal((await admin.call("GET", "/api/admin/warranty/qr?from=meesho")).status, 200);
    assert.equal((await admin.call("GET", "/api/admin/warranty/qr?from=evil")).status, 400);
  } finally {
    await set({ coverMonths: 1, couponCode: null });
  }
});

await step("requests: a WhatsApp form is saved for the admin and can be marked contacted", async () => {
  const guest = client("lead-guest");
  await guest.expect(201, "POST", "/api/leads", {
    kind: "garage_booking", name: `Lead ${RUN}`, phone: "9876543210", city: "Bengaluru",
    details: { car: "Toyota Fortuner", service: "PPF" }, message: `Hi Riderzpro, I'd like to book an appointment. ${RUN}`, page: "/contact",
  });
  const bad = await guest.call("POST", "/api/leads", { kind: "not_a_kind", message: "x" });
  assert.equal(bad.status, 400, "unknown form refused");
  const list = await admin.expect(200, "GET", "/api/admin/leads?status=new");
  const lead = list.items.find((l) => l.name === `Lead ${RUN}`);
  assert.ok(lead && lead.details.car === "Toyota Fortuner", "in the admin's requests with its details");
  await admin.expect(200, "POST", `/api/admin/leads/${lead.id}`, { status: "contacted", note: "Called back" });
  const after = await admin.expect(200, "GET", "/api/admin/leads?status=contacted");
  assert.ok(after.items.some((l) => l.id === lead.id && l.note === "Called back"));
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) console.log(failures.map((f) => `  - ${f}`).join("\n"));
await shutdown(failures.length ? 1 : 0);
