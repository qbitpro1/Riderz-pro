#!/usr/bin/env node
/**
 * Checks for orders, payments and the database rules behind them, straight on the server's own functions.
 *
 *   node scripts/test-orders.mjs
 *   TEST_DATABASE_URL=postgres://user@127.0.0.1:5432/db node scripts/test-orders.mjs   (real Postgres)
 *
 * Needs Node 24+. By default a fresh embedded database in a temp folder. With TEST_DATABASE_URL (this
 * computer only) a schema of its own, dropped at the end: run it that way too when locks, casts or time
 * limits change, because there several connections really work at once. Razorpay and email are stand-ins.
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { register } from "node:module";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

if (!process.execArgv.includes("--experimental-transform-types")) {
  const r = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", ...process.execArgv, ...process.argv.slice(1)], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}
register("./test-invoice-loader.mjs", import.meta.url);

const PG = process.env.TEST_DATABASE_URL || null;
if (PG && !["127.0.0.1", "localhost"].includes(new URL(PG).hostname)) throw new Error("TEST_DATABASE_URL must be a database on this computer");
for (const k of Object.keys(process.env)) if (/^(RESEND_|MSG91_|TWILIO_|OTP_|ORDER|ALERT_|DATABASE_|INVOICE_|ADMIN_|RAZORPAY_|CASH_|COD_|NEXT_PUBLIC_SITE_URL|SEED_)/.test(k)) delete process.env[k];
const SCHEMA = `t_orders_${process.pid}`;
Object.assign(process.env, { NODE_ENV: "development", RAZORPAY_KEY_ID: "rzp_test_fake", RAZORPAY_KEY_SECRET: "fake_secret", RAZORPAY_WEBHOOK_SECRET: "fake_hook", ALERT_EMAIL: "team@example.test", COD_MAX_TOTAL: "10000" });
if (PG) Object.assign(process.env, { DATABASE_URL: PG, DATABASE_SCHEMA: SCHEMA });

/* ---- stand-in Razorpay ---- */
const rzp = { orders: [], payments: {}, captured: [], down: false, capture: true };
const answer = (data, status = 200) => new Response(JSON.stringify(data), { status });
globalThis.fetch = async (url, init = {}) => {
  const { hostname, pathname } = new URL(url);
  assert.equal(hostname, "api.razorpay.com", `unexpected request to ${hostname}`);
  if (rzp.down) throw new TypeError("fetch failed");
  const body = init.body ? JSON.parse(init.body) : null;
  let m;
  if (pathname === "/v1/orders") {
    const o = { id: `order_${rzp.orders.length}x${process.pid}`, ...body, status: "created" };
    rzp.orders.push(o);
    return answer(o);
  }
  if ((m = /^\/v1\/payments\/(\w+)$/.exec(pathname))) return rzp.payments[m[1]] ? answer(rzp.payments[m[1]]) : answer({ error: { code: "x", description: "none" } }, 400);
  if ((m = /^\/v1\/payments\/(\w+)\/capture$/.exec(pathname))) {
    if (!rzp.capture) return answer({ error: { code: "x", description: "refused" } }, 400);
    rzp.captured.push(m[1]);
    return answer(Object.assign(rzp.payments[m[1]], { status: "captured" }));
  }
  if ((m = /^\/v1\/orders\/(\w+)\/payments$/.exec(pathname))) return answer({ items: Object.values(rzp.payments).filter((p) => p.order_id === m[1]) });
  return answer({}, 404);
};
let seq = 0;
const pay = (orderId, amount, status = "captured") => {
  const id = `pay_${++seq}x${process.pid}`;
  rzp.payments[id] = { id, order_id: orderId, amount, currency: "INR", status, method: "card", created_at: Math.floor(Date.now() / 1000) };
  return id;
};
const signed = (orderId, paymentId) => ({ razorpayOrderId: orderId, razorpayPaymentId: paymentId, razorpaySignature: createHmac("sha256", "fake_secret").update(`${orderId}|${paymentId}`).digest("hex") });

const dir = mkdtempSync(join(tmpdir(), "rzp-orders-test-"));
process.chdir(dir);
const logs = [];
for (const level of ["info", "warn", "error"]) {
  const orig = console[level].bind(console);
  console[level] = (...a) => {
    logs.push(a.map(String).join(" "));
    if (process.env.VERBOSE) orig(...a);
  };
}
let passed = 0;
const failed = [];
async function check(name, fn) {
  try {
    await fn();
    passed++;
    process.stdout.write(`  ok  ${name}\n`);
  } catch (err) {
    failed.push(name);
    process.stdout.write(`  FAIL ${name}\n       ${String(err?.message ?? err).split("\n").slice(0, 4).join("\n       ")}\n`);
  }
}

const db = await import("@/lib/db/client");
const { sql } = db;
const one = async (q, p) => Object.values((await sql(q, p))[0] ?? {})[0];
const refusal = (code) => (e) => e.code === code || assert.fail(`${e.code ?? ""} ${e.message}, wanted ${code}`);

try {
  const indus = await import("@/lib/server/indus-bootstrap");
  const admin = await import("@/lib/server/admin-auth");
  const orders = await import("@/lib/server/orders");
  const payments = await import("@/lib/server/payments");
  const customers = await import("@/lib/server/customers");
  const once = await import("@/lib/server/order-once").catch(() => null);
  const { verifyPassword } = await import("@/lib/server/security");

  /* ---- a small shop ---- */
  await sql("SELECT 1");
  await (await import("@/lib/server/catalog")).importCatalogFromFiles();
  const slugs = (await sql("SELECT slug FROM catalog_products WHERE price BETWEEN 2100 AND 6000 AND jsonb_array_length(detail->'options') = 0 ORDER BY slug LIMIT 6")).map((r) => r.slug);
  const setStock = async (slug, n) => {
    await sql("UPDATE catalog_products SET stock = $2, sale = 'on', status = 'live', updated_at = now() WHERE slug = $1", [slug, n]);
    (await import("@/lib/server/catalog")).invalidateCatalog();
  };
  const stock = (slug) => one("SELECT stock FROM catalog_products WHERE slug = $1", [slug]);
  for (const s of slugs) await setStock(s, 30);
  let phones = 0;
  const phone = () => `98${String(process.pid % 1000).padStart(3, "0")}${String(++phones).padStart(5, "0")}`;
  const customer = async () => {
    const mobile = phone();
    await sql("INSERT INTO customers (id, name, mobile, mobile_verified_at) VALUES ($1,'Buyer',$2,now())", [`cus_${mobile}`, mobile]);
    return { id: `cus_${mobile}`, mobile };
  };
  const input = (mobile, slug, more = {}) => ({
    customer: { name: "Asha Rao", mobile, email: null, address: "12 MG Road", city: "Delhi", state: "Delhi", pincode: "110001", notes: null },
    lines: [{ id: slug, qty: 1, install: false }], paymentMethod: "online", ...more,
  });
  const key = () => `testkey_${process.pid}_${++seq}_abcdefgh`;
  const online = async (slug, who) => {
    const placed = await orders.placeOrder(input(who?.mobile ?? phone(), slug), who?.id ?? null);
    const start = await payments.startOnlinePayment(placed);
    return { ...placed, rp: start.razorpayOrderId, paise: start.amountPaise };
  };
  const row = async (id) => (await sql("SELECT * FROM orders WHERE id = $1", [id]))[0];

  process.stdout.write("1. Admin team\n");
  await check("an owner can be demoted or disabled while another owner is left, and the last one can't", async () => {
    for (const n of [1, 2]) await sql("INSERT INTO admin_users (id, email, name, role, source, created_by) VALUES ($1,$2,'Owner','owner','team','test')", [`adm_o${n}`, `o${n}@example.test`]);
    const by = { id: "adm_x", email: "x@example.test", name: "X", role: "owner", source: "team" };
    await admin.changeMember(by, "adm_o1", { action: "role", role: "support" });
    assert.equal(await one("SELECT role FROM admin_users WHERE id = 'adm_o1'"), "support");
    await assert.rejects(admin.changeMember(by, "adm_o2", { action: "disable" }), refusal("last_owner"));
    await admin.changeMember(by, "adm_o1", { action: "role", role: "owner" });
    // Two owners removing each other at the same moment: one of them stays.
    const both = await Promise.allSettled(["adm_o1", "adm_o2"].map((id) => admin.changeMember(by, id, { action: "disable" })));
    assert.equal(both.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(await one("SELECT count(*)::int FROM admin_users WHERE role = 'owner' AND status = 'active'"), 1);
  });

  process.stdout.write("2. The Indus store\n");
  await check("a fresh database gets the store, with a login nobody knows and no real contact details", async () => {
    await indus.ensureIndusStore();
    const v = (await sql("SELECT * FROM vendors WHERE slug = 'indus-enterprises'"))[0];
    assert.deepEqual([v.status, v.store_only], ["draft", true], "an Offline Store, never on the website");
    assert.match(v.email, /@example\.com$/);
    assert.ok(v.password_hash.startsWith("scrypt$") && !(await verifyPassword("", v.password_hash)));
  });
  await check("an existing store is left exactly as it is, also after it was renamed", async () => {
    await sql("UPDATE vendors SET email = 'shop@example.org', mobile = '9812300000', password_hash = 'theirs', slug = 'indus-auto', store_name = 'Indus Auto' WHERE slug = 'indus-enterprises'");
    const before = JSON.stringify(await sql("SELECT * FROM vendors ORDER BY id"));
    await indus.ensureIndusStore();
    assert.equal(JSON.stringify(await sql("SELECT * FROM vendors ORDER BY id")), before);
  });

  process.stdout.write("2b. Numbers and reviews\n");
  await check("order numbers count up one by one, also when many are placed at once, and a refused order leaves no gap", async () => {
    const place = async () => Number((await orders.placeOrder(input((await customer()).mobile, slugs[0]))).number.slice(4));
    const first = await place();
    assert.ok(first > 103000);
    await assert.rejects(orders.placeOrder(input((await customer()).mobile, slugs[0], { lines: [{ id: slugs[0], qty: 9999, install: false }] })));
    await setStock(slugs[1], 0);
    await assert.rejects(orders.placeOrder(input((await customer()).mobile, slugs[1])));
    await setStock(slugs[1], 30);
    const many = await Promise.all(Array.from({ length: 8 }, place));
    assert.deepEqual(many.sort((a, b) => a - b), Array.from({ length: 8 }, (_, n) => first + 1 + n));
  });
  await check("a delivered order is asked about once: next day, in the daytime, on the phone; never after a review or a return", async () => {
    const asks = await import("@/lib/server/review-asks");
    const who = await customer();
    const o = await orders.placeOrder(input(who.mobile, slugs[2]), who.id);
    const day = (n, hour) => { const d = new Date(Date.now() + n * 86_400_000); d.setUTCHours(hour, 0, 0, 0); return d; };
    const events = () => one("SELECT count(*)::int FROM app_events WHERE order_id = $1 AND kind = 'review'", [o.id]);
    await sql("INSERT INTO customer_sessions (token_hash, customer_id, expires_at) VALUES ($1, $2, now() + interval '1 day')", [`s_${who.mobile}`, who.id]);
    await sql("INSERT INTO app_push_tokens (token, customer_id, session_hash, platform) VALUES ($1, $2, $3, 'android')", [`t_${who.mobile}`, who.id, `s_${who.mobile}`]);
    assert.equal(await asks.reviewAsk(who.id), null, "not before it has arrived");
    await sql("UPDATE orders SET status = 'completed', payment_status = 'paid', house_delivered_at = now() WHERE id = $1", [o.id]);
    assert.equal((await asks.reviewAsk(who.id)).number, o.number);
    assert.equal(await asks.canAskReview(o.id), true);
    await asks.askForReviews(new Date());
    assert.equal(await events(), 0, "not on the day itself");
    await asks.askForReviews(day(2, 20)); // 1:30 at night in India
    assert.equal(await events(), 0, "not at night");
    await asks.askForReviews(day(2, 6)); // 11:30 in the morning
    await asks.askForReviews(day(3, 6));
    assert.equal(await events(), 1, "once");
    await sql("UPDATE orders SET house_returned_at = now() WHERE id = $1", [o.id]);
    assert.equal(await asks.reviewAsk(who.id), null, "it came back");
    await sql("UPDATE orders SET house_returned_at = NULL WHERE id = $1", [o.id]);
    await sql("INSERT INTO reviews (id, customer_id, order_id, name, rating, body) VALUES ($1, $2, $3, 'Buyer', 2, 'It took too long')", [`rev_${who.mobile}`, who.id, o.id]);
    assert.equal(await asks.reviewAsk(who.id), null, "already reviewed");
    assert.equal(await asks.canAskReview(o.id), false);
  });

  process.stdout.write("3. Paying\n");
  await check("the order asks Razorpay to collect the money by itself", async () => {
    await online(slugs[0], await customer());
    assert.equal(rzp.orders.at(-1).payment?.capture, "automatic");
  });
  await check("an approved payment is collected first; one that can't be is not a paid order", async () => {
    const o = await online(slugs[0], await customer());
    const p = pay(o.rp, o.paise, "authorized");
    rzp.capture = false;
    await assert.rejects(payments.verifyCheckoutPayment(signed(o.rp, p)), refusal("payment_pending"));
    assert.deepEqual([(await row(o.id)).payment_status, (await row(o.id)).status], ["pending", "placed"]);
    rzp.capture = true;
    assert.equal((await payments.verifyCheckoutPayment(signed(o.rp, p))).paymentStatus, "paid");
    assert.ok(rzp.captured.includes(p));
  });
  await check("when Razorpay can't be asked, the order is not called paid on the signature alone", async () => {
    const o = await online(slugs[0], await customer());
    const p = pay(o.rp, o.paise);
    rzp.down = true;
    try {
      await assert.rejects(payments.verifyCheckoutPayment(signed(o.rp, p)), refusal("payment_pending"));
    } finally {
      rzp.down = false;
    }
    assert.equal((await row(o.id)).payment_status, "pending");
    await sql("UPDATE orders SET created_at = now() - interval '40 minutes' WHERE id = $1", [o.id]);
    assert.ok((await payments.releaseUnpaidOrders()).paid.includes(o.number), "the next check settles it");
  });

  process.stdout.write("4. Money to return\n");
  await check("paid after the order was cancelled: on the list, the team is told, nothing is refunded", async () => {
    const o = await online(slugs[1], await customer());
    await orders.adminChangeOrderStatus("admin", o.id, "cancelled");
    const p = pay(o.rp, o.paise);
    logs.length = 0;
    await payments.verifyCheckoutPayment(signed(o.rp, p));
    await payments.verifyCheckoutPayment(signed(o.rp, p));
    assert.equal(logs.filter((l) => l.startsWith("[mail:dev]") && l.includes("Money to return") && l.includes(o.number)).length, 1, "one email");
    const due = (await payments.moneyToReturn()).filter((d) => d.number === o.number);
    assert.deepEqual(due.map((d) => [d.kind, d.amountPaise, d.paymentId]), [["cancelled", o.paise, p]]);
    assert.equal(await one("SELECT count(*)::int FROM refunds WHERE order_id = $1", [o.id]), 0);
  });
  await check("a second payment, and one of a wrong amount, are kept for the team until returned", async () => {
    const o = await online(slugs[1], await customer());
    await payments.verifyCheckoutPayment(signed(o.rp, pay(o.rp, o.paise)));
    const second = pay(o.rp, o.paise);
    await payments.verifyCheckoutPayment(signed(o.rp, second));
    const w = await online(slugs[1], await customer());
    const wrong = pay(w.rp, 100);
    await assert.rejects(payments.verifyCheckoutPayment(signed(w.rp, wrong)), refusal("payment_mismatch"));
    const list = async () => (await payments.moneyToReturn()).filter((d) => [second, wrong].includes(d.paymentId));
    assert.deepEqual((await list()).map((d) => [d.kind, d.amountPaise]), [["second", o.paise], ["wrong_amount", 100]]);
    assert.equal(await payments.moneyToReturnCount(), (await payments.moneyToReturn()).length);
    await payments.resolveStray("admin", (await list())[1].strayId, "refunded by hand", "test");
    // Refunded in Razorpay's dashboard: its webhook takes it off the list.
    const raw = JSON.stringify({ event: "refund.processed", payload: { refund: { entity: { id: "rfnd_t1", payment_id: second, amount: o.paise } } } });
    const r = await payments.handleRazorpayWebhook(raw, createHmac("sha256", "fake_hook").update(raw).digest("hex"), "evt_t1");
    assert.equal(r.outcome, "stray_refunded");
    assert.deepEqual(await list(), []);
    assert.equal((await row(o.id)).payment_status, "paid", "the first payment stands");
  });

  process.stdout.write("5. Guests\n");
  await check("a guest's order stays small, two unpaid ones at most, and gives its pieces back sooner", async () => {
    const [slug] = slugs.slice(2);
    await setStock(slug, 30);
    const big = (qty) => ({ lines: [{ id: slug, qty, install: false }] });
    await assert.rejects(orders.placeOrder(input(phone(), slug, big(6)), null), refusal("guest_limit"));
    await assert.rejects(orders.placeOrder(input(phone(), slug, { lines: slugs.slice(0, 5).map((id) => ({ id, qty: 5, install: false })) }), null), refusal("guest_limit"));
    const me = await customer();
    await orders.placeOrder(input(me.mobile, slug, big(6)), me.id);
    const mobile = phone();
    const a = await orders.placeOrder(input(mobile, slug, big(5)), null);
    await orders.placeOrder(input(mobile, slug), null);
    await assert.rejects(orders.placeOrder(input(mobile, slug), null), refusal("guest_limit"));
    const mine = await orders.placeOrder(input(me.mobile, slug), me.id);
    const left = await stock(slug);
    await sql("UPDATE orders SET created_at = now() - interval '25 minutes' WHERE id = ANY($1)", [[a.id, mine.id]]);
    const { released } = await payments.releaseUnpaidOrders();
    assert.ok(released.includes(a.number) && !released.includes(mine.number));
    assert.equal(await stock(slug), left + 5);
  });
  await check("a coupon needs an account, and counts once for it", async () => {
    await sql("INSERT INTO coupons (id, code, title, kind, value, min_order, per_customer, created_by) VALUES ('cpn_t','NEWTEST','x','flat',100,0,1,'t')");
    const withCode = { couponCode: "NEWTEST" };
    await assert.rejects(orders.placeOrder(input(phone(), slugs[0], withCode), null), refusal("coupon_sign_in"));
    const me = await customer();
    await orders.placeOrder(input(me.mobile, slugs[0], withCode), me.id);
    await assert.rejects(orders.placeOrder(input(phone(), slugs[0], withCode), me.id), refusal("coupon_invalid"));
  });

  process.stdout.write("6. One press, one order\n");
  await check("a guest's press sent five times at once, and again after signing in, is one order", async () => {
    const k = key();
    const what = input(phone(), slugs[0]);
    const answers = await Promise.all(Array.from({ length: 5 }, () => once.placeOrderOnce(null, k, what, "t").catch((e) => e)));
    const numbers = new Set(answers.filter((r) => r.order).map((r) => r.order.number));
    assert.equal(numbers.size, 1);
    assert.ok(answers.every((r) => r.order || r.code === "in_progress"), answers.map((r) => r.message).join(" | "));
    assert.equal(await one("SELECT count(*)::int FROM orders WHERE request_key = $1", [k]), 1);
    const me = await customer();
    const again = await once.placeOrderOnce(me.id, k, what, "t");
    assert.ok(numbers.has(again.order.number) && again.repeated && again.payment);
    assert.equal(await one("SELECT customer_id FROM orders WHERE request_key = $1", [k]), me.id);
    assert.equal(await once.orderForKey((await customer()).id, k), null, "it is nobody else's");
  });
  await check("customers who used the same key can both delete their accounts", async () => {
    const k = key();
    for (const me of [await customer(), await customer()]) {
      await sql("DELETE FROM rate_limits");
      await once.placeOrderOnce(me.id, k, input(me.mobile, slugs[0], { paymentMethod: "cod" }), "t");
      await customers.deleteAccount(me.id, "app");
    }
  });

  process.stdout.write("7. Riderzpro's own parcels\n");
  await check("confirmed, shipped with a courier, corrected, delivered, returned: the customer sees each step and the stock comes back", async () => {
    const me = await customer();
    const slug = slugs[3];
    const o = await orders.placeOrder(input(me.mobile, slug, { paymentMethod: "cod" }), me.id);
    const left = await stock(slug);
    const part = async () => (await customers.customerOrderDetail(me.id, o.number)).parts[0];
    const move = (m) => orders.moveOwnPart("staff", o.id, m);
    const shipped = (more = {}) => ({ to: "shipped", courier: null, trackingNumber: null, trackingUrl: null, ...more });
    assert.equal((await part()).status, "new");
    await assert.rejects(move(shipped()), refusal("bad_transition"));
    await orders.adminChangeOrderStatus("staff", o.id, "confirmed");
    assert.equal((await part()).status, "accepted");
    await move(shipped());
    const first = (await part()).shippedAt;
    assert.ok(first && (await part()).courier === null, "a courier is optional");
    await move(shipped({ trackingNumber: "AB123", trackingUrl: "https://courier.example/AB123" }));
    const p = await part();
    assert.deepEqual([p.status, p.courier, p.trackingNumber, p.trackingUrl, p.shippedAt], ["shipped", "Courier", "AB123", "https://courier.example/AB123", first]);
    await assert.rejects(move({ to: "returned", reason: "early" }), refusal("bad_transition"));
    await move({ to: "delivered" });
    assert.deepEqual([(await row(o.id)).status, (await row(o.id)).payment_status], ["completed", "paid"]);
    await assert.rejects(orders.adminChangeOrderStatus("staff", o.id, "cancelled"), refusal("bad_transition"));
    const both = await Promise.allSettled([1, 2].map(() => move({ to: "returned", reason: "Did not fit" })));
    assert.equal(both.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(await stock(slug), left + 1, "back once");
    assert.equal((await part()).status, "returned");
  });
  await check("an order with a seller's part closes when both are done, whichever is last, and can't be cancelled once ours arrived", async () => {
    const seller = await one("SELECT id FROM vendors LIMIT 1");
    const mixed = async () => {
      const me = await customer();
      const o = await orders.placeOrder(input(me.mobile, slugs[3], { paymentMethod: "cod" }), me.id);
      await sql("INSERT INTO vendor_orders (id, order_id, vendor_id, status, subtotal, commission_rate) VALUES ($1,$2,$3,'shipped',500,10)", [`vor_${o.id}`, o.id, seller]);
      await orders.adminChangeOrderStatus("staff", o.id, "confirmed");
      return o;
    };
    const sellerDone = (o) => orders.vendorChangeStatus(seller, `vor_${o.id}`, { to: "delivered" });
    const a = await mixed();
    await orders.moveOwnPart("staff", a.id, { to: "delivered" });
    assert.equal((await row(a.id)).status, "confirmed");
    await assert.rejects(orders.adminChangeOrderStatus("staff", a.id, "cancelled"), refusal("delivered"));
    await sellerDone(a);
    assert.equal((await row(a.id)).status, "completed");
    const b = await mixed();
    await sellerDone(b);
    assert.equal((await row(b.id)).status, "confirmed", "ours is still on its way");
    await orders.moveOwnPart("staff", b.id, { to: "delivered" });
    assert.equal((await row(b.id)).status, "completed");
  });
  await check("an order completed by the version before this one counts as delivered and can be returned", async () => {
    const me = await customer();
    const o = await orders.placeOrder(input(me.mobile, slugs[3], { paymentMethod: "cod" }), me.id);
    await sql("UPDATE orders SET status = 'completed' WHERE id = $1", [o.id]);
    assert.equal((await customers.customerOrderDetail(me.id, o.number)).parts[0].status, "delivered");
    await orders.moveOwnPart("staff", o.id, { to: "returned", reason: "Damaged" });
  });
  await check("a returned order that was paid online is on the refund list, less its coupon", async () => {
    const me = await customer();
    await sql("UPDATE coupons SET per_customer = 9 WHERE id = 'cpn_t'");
    const placed = await orders.placeOrder(input(me.mobile, slugs[3], { couponCode: "NEWTEST" }), me.id);
    const s = await payments.startOnlinePayment(placed);
    await payments.verifyCheckoutPayment(signed(s.razorpayOrderId, pay(s.razorpayOrderId, s.amountPaise)));
    await orders.moveOwnPart("staff", placed.id, { to: "delivered" });
    await orders.moveOwnPart("staff", placed.id, { to: "returned", reason: "Wrong size" });
    const due = (await payments.moneyToReturn()).find((d) => d.number === placed.number);
    assert.deepEqual([due.kind, due.amountPaise], ["part", s.amountPaise]);
    assert.equal((await payments.adminPaymentSummary(placed.id)).suggestedRefundPaise, s.amountPaise);
  });
  await check("the customer's phone hears 'shipped' and 'delivered' once each", async () => {
    const me = await customer();
    await sql("INSERT INTO customer_sessions (token_hash, customer_id, expires_at, kind) VALUES ($1,$2,now() + interval '1 day','app')", [`h${me.id}`, me.id]);
    await sql("INSERT INTO app_push_tokens (token, customer_id, session_hash, platform) VALUES ($1,$2,$3,'android')", [`T${me.id}`, me.id, `h${me.id}`]);
    const o = await orders.placeOrder(input(me.mobile, slugs[3], { paymentMethod: "cod" }), me.id);
    await orders.adminChangeOrderStatus("staff", o.id, "confirmed");
    for (const n of [1, 2]) await orders.moveOwnPart("staff", o.id, { to: "shipped", courier: `C${n}`, trackingNumber: null, trackingUrl: null });
    await orders.moveOwnPart("staff", o.id, { to: "delivered" });
    assert.deepEqual((await sql("SELECT kind, ref FROM app_events WHERE order_id = $1 ORDER BY id", [o.id])).map((e) => `${e.kind}:${e.ref}`), ["confirmed:", "shipped:house", "delivered:house"]);
  });

  process.stdout.write("8. Registering for GST\n");
  await check("an order confirmed before it keeps its receipt and its seller's commission without GST; the next has both", async () => {
    const { payoutOverview, recordPayout, dueVendors } = await import("@/lib/server/payouts");
    const seller = await one("SELECT id FROM vendors LIMIT 1");
    const make = async () => {
      const me = await customer();
      const o = await orders.placeOrder(input(me.mobile, slugs[4], { paymentMethod: "cod" }), me.id);
      await sql("INSERT INTO vendor_orders (id, order_id, vendor_id, status, subtotal, commission_rate, delivered_at) VALUES ($1,$2,$3,'delivered',1000,10, now() - interval '9 days')", [`vor_${o.id}`, o.id, seller]);
      await orders.adminChangeOrderStatus("staff", o.id, "confirmed");
      return { ...o, bill: (await customers.customerOrderDetail(me.id, o.number)).bill, me };
    };
    const before = await make();
    assert.equal(before.bill, "receipt");
    Object.assign(process.env, { INVOICE_LEGAL_NAME: "Example Traders Private Limited", INVOICE_GSTIN: "29AAAAA0000A1ZY", INVOICE_ADDRESS: "1 Example Road" });
    try {
      const after = await make();
      assert.equal(after.bill, "invoice");
      assert.equal((await customers.customerOrderDetail(before.me.id, before.number)).bill, "receipt");
      const by = new Map((await payoutOverview(seller)).settlements.map((s) => [s.number, s]));
      assert.deepEqual([by.get(before.number).commissionGst, by.get(before.number).net], [0, 900]);
      assert.deepEqual([by.get(after.number).commissionGst, by.get(after.number).net], [18, 882]);
      assert.equal((await recordPayout("staff", { vendorId: seller, vendorOrderIds: [`vor_${before.id}`], reference: "T1" })).net, 900);
      assert.equal((await dueVendors()).find((v) => v.vendorId === seller).orders.find((o) => o.number === after.number).net, 882);
    } finally {
      for (const k of ["INVOICE_LEGAL_NAME", "INVOICE_GSTIN", "INVOICE_ADDRESS"]) delete process.env[k];
    }
  });

  if (PG) {
    process.stdout.write("9. A database that hangs (real Postgres)\n");
    await check("the server stops a statement after 15 seconds, and slow work is allowed longer", async () => {
      assert.equal(await one("SHOW statement_timeout"), "15s");
      assert.equal(await one("SELECT current_setting('search_path')"), SCHEMA);
      const [slow] = await db.sqlSlow("SELECT current_setting('statement_timeout') AS t");
      assert.equal(slow.t, "30min");
      assert.equal(await one("SHOW statement_timeout"), "15s", "only for that work");
    });
    await check("one that accepts and never answers fails a query within 6 seconds, not never", async () => {
      const deaf = net.createServer(() => {});
      await new Promise((r) => deaf.listen(0, "127.0.0.1", r));
      const code = `const db = await import("@/lib/db/client"); const t = Date.now(); await db.sql("SELECT 1").then(() => {}, () => {}); console.log(Date.now() - t); process.exit(0);`;
      const loader = `data:text/javascript,${encodeURIComponent(`import { register } from "node:module"; register(${JSON.stringify(new URL("./test-invoice-loader.mjs", import.meta.url).href)});`)}`;
      const { spawn } = await import("node:child_process");
      const child = spawn(process.execPath, ["--experimental-transform-types", "--no-warnings", "--import", loader, "--input-type=module", "-e", code], { env: { ...process.env, DATABASE_SCHEMA: "", DATABASE_URL: `postgres://x@127.0.0.1:${deaf.address().port}/x` } });
      let out = "";
      child.stdout.on("data", (d) => (out += d));
      const timer = setTimeout(() => child.kill(), 12_000);
      await new Promise((r) => child.once("exit", r));
      clearTimeout(timer);
      deaf.close();
      assert.ok(Number(out) > 0 && Number(out) < 6_000, `answered after "${out.trim()}" ms`);
    });
  }
} finally {
  if (PG) await sql(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`).catch(() => {});
  process.chdir(tmpdir());
  rmSync(dir, { recursive: true, force: true });
}
process.stdout.write(`\n${passed} passed, ${failed.length} failed${PG ? " (Postgres)" : " (embedded)"}\n`);
process.exit(failed.length ? 1 : 0);
