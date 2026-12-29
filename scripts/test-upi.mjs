#!/usr/bin/env node
/**
 * Checks for orders paid by scanning our UPI code (src/lib/server/upi.ts), straight on the server's own functions:
 * nothing but the team's approval makes an order paid, and no money the customer sent is ever forgotten.
 *
 *   node scripts/test-upi.mjs
 *   TEST_DATABASE_URL=postgres://user@127.0.0.1:5432/db node scripts/test-upi.mjs   (real Postgres: real races)
 *
 * Needs Node 24+. A fresh embedded database in a temp folder, or a schema of its own, dropped at the end.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

if (!process.execArgv.includes("--experimental-transform-types")) {
  const r = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", ...process.execArgv, ...process.argv.slice(1)], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}
register("./test-invoice-loader.mjs", import.meta.url);

const PG = process.env.TEST_DATABASE_URL || null;
if (PG && !["127.0.0.1", "localhost"].includes(new URL(PG).hostname)) throw new Error("TEST_DATABASE_URL must be a database on this computer");
for (const k of Object.keys(process.env)) if (/^(RESEND_|MSG91_|TWILIO_|OTP_|ORDER|ALERT_|DATABASE_|INVOICE_|ADMIN_|RAZORPAY_|CASH_|COD_|UPI_|NEXT_PUBLIC_SITE_URL|SEED_)/.test(k)) delete process.env[k];
const SCHEMA = `t_upi_${process.pid}`;
Object.assign(process.env, { NODE_ENV: "development" });
if (PG) Object.assign(process.env, { DATABASE_URL: PG, DATABASE_SCHEMA: SCHEMA });
globalThis.fetch = async (url) => assert.fail(`nothing may leave this machine: ${url}`);

const sharp = (await import("sharp")).default;
let shade = 0;
/** A different picture every time, unless one is passed around. */
const picture = async () => new File([await sharp({ create: { width: 400, height: 800, channels: 3, background: { r: ++shade, g: 90, b: 40 } } }).png().toBuffer()], "pay.png", { type: "image/png" });

const dir = mkdtempSync(join(tmpdir(), "rzp-upi-test-"));
process.chdir(dir);
for (const level of ["info", "warn", "error"]) {
  const orig = console[level].bind(console);
  console[level] = (...a) => void (process.env.VERBOSE && orig(...a));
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
    process.stdout.write(`  FAIL ${name}\n       ${String(err?.stack ?? err).split("\n").slice(0, 6).join("\n       ")}\n`);
  }
}

const { sql } = await import("@/lib/db/client");
const one = async (q, p) => Object.values((await sql(q, p))[0] ?? {})[0];
const refusal = (code) => (e) => e.code === code || assert.fail(`${e.code ?? ""} ${e.message}, wanted ${code}`);

try {
  const orders = await import("@/lib/server/orders");
  const payments = await import("@/lib/server/payments");
  const upi = await import("@/lib/server/upi");
  const once = await import("@/lib/server/order-once");
  const house = await import("@/lib/server/house-store");
  const customers = await import("@/lib/server/customers");
  const catalog = await import("@/lib/server/catalog");

  await sql("SELECT 1");
  await catalog.importCatalogFromFiles();
  const slug = (await sql("SELECT slug FROM catalog_products WHERE price BETWEEN 2100 AND 6000 AND jsonb_array_length(detail->'options') = 0 ORDER BY slug LIMIT 1"))[0].slug;
  const cheap = (await sql("SELECT slug FROM catalog_products WHERE price BETWEEN 100 AND 700 AND jsonb_array_length(detail->'options') = 0 ORDER BY slug LIMIT 1"))[0].slug;
  await sql("UPDATE catalog_products SET stock = 100, sale = 'on', status = 'live', updated_at = now() WHERE slug = ANY($1)", [[slug, cheap]]);
  catalog.invalidateCatalog();
  const stock = () => one("SELECT stock FROM catalog_products WHERE slug = $1", [slug]);
  let n = 0;
  const customer = async () => {
    const mobile = `97${String(process.pid % 1000).padStart(3, "0")}${String(++n).padStart(5, "0")}`;
    await sql("INSERT INTO customers (id, name, mobile, mobile_verified_at) VALUES ($1,'Buyer',$2,now())", [`cus_${mobile}`, mobile]);
    return { id: `cus_${mobile}`, mobile };
  };
  const input = (me, more = {}) => ({
    customer: { name: "Asha Rao", mobile: me.mobile, email: null, address: "12 MG Road", city: "Delhi", state: "Delhi", pincode: "110001", notes: null },
    lines: [{ id: slug, qty: 1, install: false }], paymentMethod: "upi", ...more,
  });
  const key = () => `testkey_${process.pid}_${++n}_abcdefgh`;
  const place = async (me, more) => {
    await sql("DELETE FROM rate_limits");
    const r = await once.placeOrderOnce(me.id, key(), input(me, more), "t");
    return { ...r.order, id: await one("SELECT id FROM orders WHERE number = $1", [r.order.number]) };
  };
  const row = async (id) => (await sql("SELECT o.*, u.status AS upi, u.hold_until FROM orders o LEFT JOIN upi_payments u ON u.order_id = o.id WHERE o.id = $1", [id]))[0];
  const openProof = async (id) => (await upi.upiForAdmin(id)).proofs.find((p) => p.decision === null)?.id;
  const send = async (me, o, file, ref = "") => upi.submitUpiProof(me.id, o.number, file ?? (await picture()), ref);
  const approve = async (o, proofId) => upi.decideUpiProof("boss@example.test", o.id, { proofId: proofId ?? (await openProof(o.id)), approve: true });
  const runOut = (id) => sql("UPDATE upi_payments SET hold_until = now() - interval '1 minute' WHERE order_id = $1", [id]);

  process.stdout.write("1. Who pays how\n");
  await check("cash stops at 1,000 rupees and says to pay by UPI; UPI needs an account", async () => {
    const me = await customer();
    await assert.rejects(place(me, { paymentMethod: "cod" }), (e) => e.code === "cod_limit" && /₹1,000.*by UPI/.test(e.message));
    const small = await place(me, { paymentMethod: "cod", lines: [{ id: cheap, qty: 1, install: false }] });
    assert.ok(small.total <= 1000);
    assert.equal((await row(small.id)).upi, null);
    await assert.rejects(once.placeOrderOnce(null, key(), input(me), "t"), refusal("sign_in_for_upi"));
    process.env.UPI_PAYMENTS = "off";
    await assert.rejects(place(me), refusal("upi_unavailable"));
    delete process.env.UPI_PAYMENTS;
  });
  await check("one press is one order, also five times at once, and pressing again finds it", async () => {
    const me = await customer();
    const k = key();
    await sql("DELETE FROM rate_limits");
    const all = await Promise.all(Array.from({ length: 5 }, () => once.placeOrderOnce(me.id, k, input(me), "t")));
    assert.equal(new Set(all.map((r) => r.order.number)).size, 1);
    assert.ok(all.every((r) => r.upi === true && r.paid === false && r.payment === null));
    const known = await once.giveUpKey(me.id, k);
    assert.deepEqual([known.status, known.upi, known.paid], ["placed", true, false], "changing the cart never cancels an order the customer may be paying");
  });
  await check("ordering again after the warning cancels the waiting order and frees its stock, but never one with a screenshot", async () => {
    const [me, other] = [await customer(), await customer()];
    const press = async (more) => {
      await sql("DELETE FROM rate_limits");
      const k = key();
      const { order } = await once.placeOrderOnce(me.id, k, input(me, more), "t");
      return { k, number: order.number, id: await one("SELECT id FROM orders WHERE number = $1", [order.number]) };
    };
    const before = await stock();
    const first = await press();
    assert.equal((await once.placeOrderOnce(me.id, first.k, input(me), "t")).order.number, first.number, "the same press again is the same order");
    assert.equal(await once.giveUpKey(other.id, first.k, true), null, "not somebody else's");
    assert.equal((await row(first.id)).status, "placed");
    const all = await Promise.all([once.giveUpKey(me.id, first.k, true), once.giveUpKey(me.id, first.k, true)]);
    assert.ok(all.every((k) => k.status === "cancelled"));
    assert.equal(await stock(), before, "back once, not twice");
    await send(me, first);
    assert.equal((await row(first.id)).upi, "submitted", "paid after all: its page still takes the screenshot");
    const second = await press();
    await send(me, second);
    assert.equal((await once.giveUpKey(me.id, second.k, true)).status, "placed", "a screenshot was sent");
    const third = await press();
    await Promise.allSettled([send(me, third), once.giveUpKey(me.id, third.k, true)]);
    const r = await row(third.id);
    assert.equal(r.upi, "submitted", "sent at the same moment: the screenshot is kept either way");
  });
  await check("a customer may have three unpaid orders open, not four, even pressing at once", async () => {
    const me = await customer();
    await sql("DELETE FROM rate_limits");
    const all = await Promise.all(Array.from({ length: 5 }, () => once.placeOrderOnce(me.id, key(), input(me), "t").catch((e) => e.code)));
    assert.equal(all.filter((r) => r.order).length, 3);
    assert.equal(all.filter((r) => r === "upi_open").length, 2);
  });

  process.stdout.write("2. Until the team approves, nothing is paid\n");
  await check("an unpaid order holds its stock, no seller sees it, and it can't be confirmed by hand", async () => {
    const me = await customer();
    const before = await stock();
    const o = await place(me);
    assert.equal(await stock(), before - 1);
    const waiting = async () => (await orders.ordersWaitingForApproval(null)).filter((x) => x.number === o.number);
    assert.deepEqual(await waiting(), [], "nothing to say before a screenshot");
    const r = await row(o.id);
    assert.deepEqual([r.status, r.payment_method, r.payment_status, r.upi], ["placed", "online", "pending", "waiting"]);
    assert.equal((await house.houseOrders(500)).some((x) => x.id === o.id), false);
    await assert.rejects(orders.adminChangeOrderStatus("a", o.id, "confirmed"), refusal("awaiting_payment"));
    await send(me, o);
    assert.equal((await row(o.id)).payment_status, "pending", "a screenshot is not a payment");
    assert.equal((await house.houseOrders(500)).some((x) => x.id === o.id), false);
    await assert.rejects(orders.adminChangeOrderStatus("a", o.id, "confirmed"), refusal("awaiting_payment"));
    assert.match((await payments.customerOrderPayment(me.id, o.number)).label, /checking/);
    const [seen] = await waiting();
    assert.deepEqual([seen.items.length, seen.items[0].qty, Object.keys(seen).sort()], [1, 1, ["city", "createdAt", "customerName", "items", "number", "state"]], "no phone or address yet");
    assert.deepEqual(await orders.ordersWaitingForApproval("ven_someone_else"), []);
    assert.equal((await house.houseOverview()).orders.recent.some((x) => x.id === o.id), false, "nor counted as an order to handle");
    await approve(o);
    assert.deepEqual(await waiting(), [], "approved: it moves to the orders");
    assert.equal((await house.houseOrders(500)).find((x) => x.id === o.id).step, "accepted");
  });
  await check("approving it: paid in full, confirmed, and Riderzpro's seller panel shows it with the screenshot", async () => {
    const me = await customer();
    const o = await place(me);
    await send(me, o, null, "4123 5678 9012");
    assert.deepEqual(await approve(o), { confirmed: true });
    const r = await row(o.id);
    assert.deepEqual([r.status, r.payment_status, r.upi, Boolean(r.paid_at), Boolean(r.receipt_at)], ["confirmed", "paid", "approved", true, true]);
    const s = await payments.adminPaymentSummary(o.id);
    assert.deepEqual([s.paidPaise, s.refundablePaise, s.payments.length], [o.total * 100, o.total * 100, 0]);
    const seen = (await house.houseOrders(500)).find((x) => x.id === o.id);
    assert.deepEqual([seen.payment, seen.paidOnline, seen.upi.reference], ["Paid by UPI", true, "412356789012"]);
    assert.match(seen.upi.imageUrl, /^\/api\/payment-proofs\/fil_/);
    assert.match((await payments.customerOrderPayment(me.id, o.number)).label, /^Paid by UPI on /);
    await assert.rejects(send(me, o), refusal("already_paid"));
  });
  await check("two people approving, or one approving while the other turns it down, at the same moment: one of them wins", async () => {
    for (const second of [{ approve: true }, { approve: false, reason: "No money" }]) {
      const me = await customer();
      const o = await place(me);
      await send(me, o);
      const proofId = await openProof(o.id);
      const both = await Promise.all([{ approve: true }, second].map((d) => upi.decideUpiProof("x", o.id, { proofId, ...d }).catch((e) => e.code)));
      assert.equal(both.filter((x) => x === "already_decided").length, 1, JSON.stringify(both));
      const paid = (await row(o.id)).payment_status === "paid";
      assert.equal(await one("SELECT count(*)::int FROM payments WHERE order_id = $1", [o.id]), paid ? 1 : 0);
    }
  });
  await check("the same screenshot sent twice at once is kept once, and no file is left behind", async () => {
    const me = await customer();
    const o = await place(me);
    const file = await picture();
    const files = await one("SELECT count(*)::int FROM files WHERE kind = 'payment_proof'");
    const both = await Promise.all([send(me, o, file), send(me, o, file)].map((p) => p.then(() => "sent", (e) => e.code)));
    assert.deepEqual(both.sort(), ["already_sent", "sent"]);
    assert.equal(await one("SELECT count(*)::int FROM files WHERE kind = 'payment_proof'"), files + 1);
  });

  process.stdout.write("3. Turned down, run out, cancelled\n");
  await check("turned down: the customer reads why, has a day again and can send another; the old one can't be approved later", async () => {
    const me = await customer();
    const o = await place(me);
    await send(me, o);
    const first = await openProof(o.id);
    await upi.decideUpiProof("x", o.id, { proofId: first, approve: false, reason: "Rs 100 short" });
    const v = await upi.upiForCustomer(me.id, o.number);
    assert.deepEqual([v.status, v.reason, v.canSend], ["rejected", "Rs 100 short", true]);
    assert.ok(Date.parse(v.holdUntil) > Date.now() + 23 * 3600_000);
    await assert.rejects(approve(o, first), refusal("already_decided"));
    await send(me, o);
    assert.equal((await upi.upiForCustomer(me.id, o.number)).reason, null);
    await approve(o);
    assert.equal((await row(o.id)).status, "confirmed");
  });
  await check("an order nobody paid runs out after its day, not before, and its stock comes back", async () => {
    const me = await customer();
    const o = await place(me);
    await sql("UPDATE orders SET created_at = now() - interval '3 hours' WHERE id = $1", [o.id]);
    assert.equal((await payments.releaseUnpaidOrders()).released.includes(o.number), false, "Razorpay's 30 minutes don't apply");
    const left = await stock();
    await runOut(o.id);
    assert.ok((await payments.releaseUnpaidOrders()).released.includes(o.number));
    assert.equal(await stock(), left + 1);
    assert.equal((await row(o.id)).status, "cancelled");
  });
  await check("one with a screenshot waiting never runs out, however late the team looks", async () => {
    const me = await customer();
    const o = await place(me);
    await send(me, o);
    await runOut(o.id);
    await sql("UPDATE orders SET created_at = now() - interval '10 days' WHERE id = $1", [o.id]);
    assert.equal((await payments.releaseUnpaidOrders()).released.includes(o.number), false);
    await approve(o);
    assert.equal((await row(o.id)).status, "confirmed");
  });
  await check("the screenshot and the end of the hold at the same moment: never cancelled with a screenshot unseen", async () => {
    for (let i = 0; i < 6; i++) {
      const me = await customer();
      const o = await place(me);
      await runOut(o.id);
      await Promise.all([send(me, o), payments.releaseUnpaidOrders()]);
      const r = await row(o.id);
      assert.equal(r.upi, "submitted", "the team sees it either way");
    }
  });
  await check("paid but the order had run out: the money is recorded, the order stays cancelled, and Refunds lists it", async () => {
    const me = await customer();
    const o = await place(me);
    await runOut(o.id);
    await payments.releaseUnpaidOrders();
    const left = await stock();
    assert.deepEqual([(await upi.upiForCustomer(me.id, o.number)).canSend, await upi.upiQrFor(me.id, o.number)], [true, null], "it can be reported, but not paid any more");
    await send(me, o);
    assert.deepEqual(await approve(o), { confirmed: false });
    const r = await row(o.id);
    assert.deepEqual([r.status, r.payment_status], ["cancelled", "paid"]);
    assert.equal(await stock(), left, "the stock isn't taken again");
    const due = (await payments.moneyToReturn()).find((d) => d.orderId === o.id);
    assert.deepEqual([due.kind, due.amountPaise], ["cancelled", o.total * 100]);
    await sql("UPDATE upi_payments SET status = 'waiting' WHERE order_id = $1", [o.id]);
  });
  await check("after a month a cancelled order takes no more screenshots", async () => {
    const me = await customer();
    const o = await place(me);
    await runOut(o.id);
    await payments.releaseUnpaidOrders();
    await sql("UPDATE orders SET created_at = now() - interval '31 days' WHERE id = $1", [o.id]);
    await assert.rejects(send(me, o), refusal("too_late"));
  });

  process.stdout.write("4. Money back, by hand\n");
  await check("a refund is recorded, in parts too, never above what was paid, and the customer sees it", async () => {
    const me = await customer();
    const o = await place(me);
    await send(me, o);
    await approve(o);
    await orders.adminChangeOrderStatus("a", o.id, "cancelled");
    assert.ok((await payments.moneyToReturn()).some((d) => d.orderId === o.id));
    await assert.rejects(payments.adminRefund("a", o.id, { amountRupees: o.total + 1, reason: "too much" }), refusal("invalid"));
    assert.equal((await payments.adminRefund("a", o.id, { amountRupees: 100, reason: "part" })).status, "processed");
    assert.equal((await row(o.id)).payment_status, "partially_refunded");
    const both = await Promise.all([1, 2].map(() => payments.adminRefund("a", o.id, { amountRupees: null, reason: "rest" }).catch((e) => e.code)));
    assert.equal(both.filter((x) => x === "fully_refunded").length, 1);
    assert.equal((await row(o.id)).payment_status, "refunded");
    assert.equal((await payments.moneyToReturn()).some((d) => d.orderId === o.id), false);
    assert.equal((await payments.customerOrderPayment(me.id, o.number)).label, "Refunded in full");
  });

  process.stdout.write("5. Tricks\n");
  await check("another customer can't see, pay or send for the order", async () => {
    const [me, other] = [await customer(), await customer()];
    const o = await place(me);
    assert.equal(await upi.upiForCustomer(other.id, o.number), null);
    assert.equal(await upi.upiQrFor(other.id, o.number), null);
    await assert.rejects(send(other, o), refusal("not_found"));
  });
  await check("one payment for two orders: the team is warned about the picture and about the transaction ID", async () => {
    const [me, other] = [await customer(), await customer()];
    const [a, b, c] = [await place(me), await place(other), await place(other)];
    const file = await picture();
    await send(me, a, file, "998877665544");
    await send(other, b, file);
    await send(other, c, null, "9988-7766 5544");
    const warns = async (o) => (await upi.upiForAdmin(o.id)).proofs[0].alsoOn.map((x) => `${x.what}:${x.number}`);
    assert.deepEqual(await warns(b), [`picture:${a.number}`]);
    assert.deepEqual(await warns(c), [`reference:${a.number}`]);
    assert.deepEqual((await warns(a)).sort(), [`picture:${b.number}`, `reference:${c.number}`].sort());
  });
  await check("only pictures, a sensible transaction ID, and a limited number of tries", async () => {
    const me = await customer();
    const o = await place(me);
    await assert.rejects(send(me, o, new File([Buffer.from("%PDF-1.4 x")], "a.png", { type: "image/png" })), refusal("file_type"));
    await assert.rejects(send(me, o, new File([Buffer.from("<svg onload=alert(1)>")], "a.svg", { type: "image/svg+xml" })), refusal("file_type"));
    await assert.rejects(send(me, o, new File([], "a.png")), refusal("empty_file"));
    await assert.rejects(send(me, o, null, "12"), refusal("invalid"));
    assert.equal((await upi.upiForCustomer(me.id, o.number)).status, "waiting");
    for (let i = 0; i < 20; i++) await send(me, o, new File([], "a.png")).catch(() => {});
    await assert.rejects(send(me, o), refusal("rate_limited"));
  });
  await check("the amount is the order's own, whatever the browser says, and the QR code carries it", async () => {
    const me = await customer();
    await assert.rejects(place(me, { expectedTotal: 1 }), refusal("price_changed"));
    const o = await place(me);
    assert.equal(await one("SELECT amount FROM upi_payments WHERE order_id = $1", [o.id]), await one("SELECT total FROM orders WHERE id = $1", [o.id]));
    const png = await upi.upiQrFor(me.id, o.number);
    assert.equal((await sharp(png).metadata()).format, "png");
  });
  await check("an account can still be deleted; its orders and screenshots stay on record", async () => {
    const me = await customer();
    const o = await place(me);
    await send(me, o);
    await customers.deleteAccount(me.id, "app");
    assert.equal((await upi.upiForAdmin(o.id)).proofs.length, 1);
  });
} finally {
  if (PG) await sql(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`).catch(() => {});
  process.chdir(tmpdir());
  rmSync(dir, { recursive: true, force: true });
}
process.stdout.write(`\n${passed} passed, ${failed.length} failed${PG ? " (Postgres)" : " (embedded)"}\n`);
process.exit(failed.length ? 1 : 0);
