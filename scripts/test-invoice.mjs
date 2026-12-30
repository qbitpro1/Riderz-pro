#!/usr/bin/env node
/**
 * Checks for customer invoices and order messages (Phase 4b).
 *
 *   node scripts/test-invoice.mjs
 *   TEST_DATABASE_URL=postgres://… node scripts/test-invoice.mjs   an empty database on a real Postgres
 *
 * Needs Node 24+ (built-in TypeScript type stripping). Runs on a fresh embedded database in a temp
 * folder (never .data/pglite, so the dev server can keep running), with every provider key removed
 * and `fetch` replaced by a recorder: nothing is ever sent.
 *
 *   1. GST maths: within a state (CGST + SGST, the same), across states (IGST), 0% lines,
 *      totals equal the GST-inclusive amounts
 *   2. amount in words (Indian numbering), financial year in India time
 *   3. invoice numbers: per financial year, across the 31 March / 1 April boundary, gap-free after
 *      a rollback, never shared by concurrent issues; one invoice per order (idempotent)
 *      Sellers' bills: their own details and series, also when two share a GSTIN; who may open what, and when
 *   4. order confirmation email + SMS go out once (console provider), failed sends retry, a missing
 *      MSG91 template skips the SMS
 *   5. sign-in codes (otp.ts) unchanged: console code, send + verify, and the provider requests have
 *      the same shape as before the refactor
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The app uses TypeScript parameter properties (e.g. ApiError), which need type transformation.
if (!process.execArgv.includes("--experimental-transform-types")) {
  const r = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", ...process.execArgv, ...process.argv.slice(1)], {
    stdio: "inherit",
  });
  process.exit(r.status ?? 1);
}

register("./test-invoice-loader.mjs", import.meta.url);

/* ---- safety: no keys, no network ---- */
for (const k of Object.keys(process.env)) {
  if (/^(RESEND_|MSG91_|TWILIO_|OTP_|ORDERS_EMAIL|DATABASE_|NEXT_PUBLIC_SITE_URL)/.test(k)) delete process.env[k];
}
process.env.NODE_ENV = "development";
// A throwaway Postgres instead of the embedded one: there, issues really run at the same moment.
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
// A made-up company: the real one is only ever in the server's settings.
const COMPANY = { INVOICE_LEGAL_NAME: "Example Traders Private Limited", INVOICE_GSTIN: "29AAAAA0000A1ZY", INVOICE_ADDRESS: "1 Example Road, Bengaluru, Karnataka 560001" };
Object.assign(process.env, COMPANY);
const sent = [];
let fetchAnswer = () => new Response(JSON.stringify({ id: "fake_1", message: "req_1", sid: "SM1", request_id: "otp_1" }), { status: 200 });
globalThis.fetch = async (url, init = {}) => {
  sent.push({ url: String(url), init });
  return fetchAnswer();
};

const dir = mkdtempSync(join(tmpdir(), "rzp-invoice-test-"));
process.chdir(dir);

/* ---- console capture ---- */
const logs = [];
for (const level of ["info", "warn", "error"]) {
  const orig = console[level].bind(console);
  console[level] = (...a) => {
    logs.push(a.map(String).join(" "));
    if (process.env.VERBOSE) orig(...a);
  };
}

let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    process.stdout.write(`  ok  ${name}\n`);
  } catch (err) {
    process.stdout.write(`  FAIL ${name}\n`);
    throw err;
  }
}

try {
  const gst = await import("@/lib/invoice/gst");
  const db = await import("@/lib/db/client");
  const inv = await import("@/lib/server/customer-invoice");
  const bills = await import("@/lib/server/seller-bills");
  const app = await import("@/lib/server/app/orders");
  const msg = await import("@/lib/server/messaging");
  const mail = await import("@/lib/server/order-emails");
  const otp = await import("@/lib/server/otp");

  console.log = (...a) => process.stdout.write(a.join(" ") + "\n");
  process.stdout.write("1. GST maths\n");

  const line = (unitPrice, gstRate, qty = 1, kind = "goods") => ({ kind, title: "x", variant: null, qty, unitPrice, hsn: "8708", gstRate });

  await check("intra-state: 1000 at 18% → 848 + CGST 76 + SGST 76 (always the same)", () => {
    const r = gst.computeInvoice([line(1000, 18)], { supplierState: "Karnataka", buyerState: "karnataka " });
    assert.equal(r.intraState, true);
    assert.deepEqual([r.lines[0].taxable, r.lines[0].cgst, r.lines[0].sgst, r.lines[0].igst], [848, 76, 76, 0]);
  });
  await check("inter-state: 1000 at 18% → 847 + IGST 153", () => {
    const r = gst.computeInvoice([line(1000, 18)], { supplierState: "Karnataka", buyerState: "Delhi" });
    assert.equal(r.intraState, false);
    assert.deepEqual([r.lines[0].taxable, r.lines[0].cgst, r.lines[0].sgst, r.lines[0].igst], [847, 0, 0, 153]);
  });
  await check("0% (exempt) line: no tax, taxable = amount", () => {
    const r = gst.computeInvoice([line(500, 0, 2)], { supplierState: "Karnataka", buyerState: "Karnataka" });
    assert.deepEqual([r.lines[0].taxable, r.lines[0].cgst, r.lines[0].sgst, r.lines[0].amount], [1000, 0, 0, 1000]);
  });
  await check("rounding: every line and the totals add up exactly (many prices, 0/5/12/18/28%)", () => {
    for (const intra of [true, false]) {
      const lines = [];
      for (let p = 1; p <= 3000; p += 37) lines.push(line(p, [0, 5, 12, 18, 28][p % 5], (p % 3) + 1));
      const r = gst.computeInvoice(lines, { supplierState: "Karnataka", buyerState: intra ? "Karnataka" : "Kerala" });
      for (const l of r.lines) {
        assert.equal(l.taxable + l.cgst + l.sgst + l.igst, l.amount);
        assert.equal(l.cgst, l.sgst);
        assert.ok(Math.abs(l.cgst + l.sgst + l.igst - (l.amount * l.gstRate) / (100 + l.gstRate)) <= 1);
        assert.equal(l.amount, l.rate * l.qty);
      }
      assert.equal(r.totals.taxable + r.totals.cgst + r.totals.sgst + r.totals.igst, r.totals.amount);
      assert.equal(r.totals.amount, lines.reduce((n, l) => n + l.unitPrice * l.qty, 0));
      const byRate = gst.taxByRate(r.lines);
      assert.equal(byRate.reduce((n, x) => n + x.amount, 0), r.totals.amount);
    }
  });

  process.stdout.write("2. Words and financial year\n");
  await check("amount in words, Indian numbering", () => {
    assert.equal(gst.rupeesInWords(0), "Rupees Zero Only");
    assert.equal(gst.rupeesInWords(1), "Rupees One Only");
    assert.equal(gst.rupeesInWords(118), "Rupees One Hundred Eighteen Only");
    assert.equal(gst.rupeesInWords(4999), "Rupees Four Thousand Nine Hundred Ninety-Nine Only");
    assert.equal(gst.rupeesInWords(124900), "Rupees One Lakh Twenty-Four Thousand Nine Hundred Only");
    assert.equal(gst.rupeesInWords(1000005), "Rupees Ten Lakh Five Only");
    assert.equal(gst.rupeesInWords(123456789), "Rupees Twelve Crore Thirty-Four Lakh Fifty-Six Thousand Seven Hundred Eighty-Nine Only");
  });
  await check("financial year turns at midnight 1 April, India time", () => {
    assert.equal(gst.financialYear(new Date("2027-03-31T18:29:59Z")), "2026-27");
    assert.equal(gst.financialYear(new Date("2027-03-31T18:30:00Z")), "2027-28");
    assert.equal(gst.financialYear(new Date("2026-01-15T10:00:00Z")), "2025-26");
    assert.equal(gst.financialYear(new Date("2099-12-31T10:00:00Z")), "2099-00");
    assert.equal(gst.formatInvoiceNumber("2026-27", 1), "RZP/26-27/00001");
  });

  process.stdout.write("3. Invoice numbers (fresh embedded database)\n");
  let n = 0;
  const mkOrder = async ({ state = "Karnataka", shipping = 99, house = [[1000, 0]], vendorItems = [], status = "confirmed", email = "buyer@example.test" } = {}) => {
    n++;
    const id = `ord_test${n}`;
    const merch = [...house.map(([p, i]) => p + i), ...vendorItems].reduce((a, b) => a + b, 0);
    await db.sql(
      `INSERT INTO orders (id, number, status, customer_name, customer_phone, customer_email, address, city, state, pincode, subtotal, shipping, total)
       VALUES ($1,$2,$3,'Ravi Kumar','9123456780',$4,'12 MG Road','Bengaluru',$5,'560001',$6,$7,$8)`,
      [id, `RZP-T${String(n).padStart(5, "0")}`, status, email, state, merch, shipping, merch + shipping],
    );
    let k = 0;
    for (const [price, install] of house) {
      await db.sql(
        `INSERT INTO order_items (id, order_id, product_kind, product_ref, title, unit_price, install_price, qty, line_total)
         VALUES ($1,$2,'house','unknown-product','Seat covers',$3,$4,1,$5)`,
        [`itm_${id}_${k++}`, id, price, install, price + install],
      );
    }
    if (vendorItems.length) {
      await db.sql(
        `INSERT INTO vendors (id, email, mobile, password_hash, full_name, business_type, status, store_name)
         VALUES ('ven_t','s@example.test','9000000000','x','Seller','company','approved','Indus Enterprises') ON CONFLICT DO NOTHING`,
      );
      await db.sql("INSERT INTO vendor_orders (id, order_id, vendor_id, subtotal, commission_rate) VALUES ($1,$2,'ven_t',$3,10)", [
        `vor_${id}`, id, vendorItems.reduce((a, b) => a + b, 0),
      ]);
      for (const price of vendorItems) {
        await db.sql(
          `INSERT INTO order_items (id, order_id, vendor_order_id, product_kind, product_ref, title, unit_price, qty, line_total)
           VALUES ($1,$2,$3,'vendor','vp_x','Dashcam',$4,1,$4)`,
          [`itm_${id}_${k++}`, id, `vor_${id}`, price],
        );
      }
    }
    return id;
  };

  const mar31 = new Date("2027-03-31T18:00:00Z"); // 23:30 IST, 31 March 2027
  const apr1 = new Date("2027-03-31T18:31:00Z"); // 00:01 IST, 1 April 2027

  await check("first invoice of a year is 00001; the next year starts again", async () => {
    const a = await inv.issueCustomerInvoice(await mkOrder(), { at: mar31 });
    const b = await inv.issueCustomerInvoice(await mkOrder(), { at: mar31 });
    const c = await inv.issueCustomerInvoice(await mkOrder(), { at: apr1 });
    assert.equal(a.number, "RZP/26-27/00001");
    assert.equal(b.number, "RZP/26-27/00002");
    assert.equal(c.number, "RZP/27-28/00001");
  });

  await check("issuing twice answers the same invoice (one per order)", async () => {
    const id = await mkOrder();
    const a = await inv.issueCustomerInvoice(id, { at: apr1 });
    const b = await inv.issueCustomerInvoice(id, { at: apr1 });
    const [same1, same2] = await Promise.all([inv.issueCustomerInvoice(id), inv.issueCustomerInvoice(id)]);
    assert.equal(a.number, "RZP/27-28/00002");
    for (const x of [b, same1, same2]) assert.equal(x.number, a.number);
    const rows = await db.sql("SELECT count(*)::int AS c FROM customer_invoices WHERE order_id = $1", [id]);
    assert.equal(rows[0].c, 1);
  });

  await check("a rolled-back allocation leaves no gap", async () => {
    await assert.rejects(
      db.transaction(async (q) => {
        await inv.allocateInvoiceNumber(q, apr1);
        throw new Error("boom");
      }),
      /boom/,
    );
    const x = await inv.issueCustomerInvoice(await mkOrder(), { at: apr1 });
    assert.equal(x.number, "RZP/27-28/00003");
  });

  await check("20 concurrent issues: 20 distinct, consecutive numbers", async () => {
    const ids = [];
    for (let i = 0; i < 20; i++) ids.push(await mkOrder());
    const out = await Promise.all(ids.map((id) => inv.issueCustomerInvoice(id, { at: apr1 })));
    const seqs = out.map((o) => Number(o.number.split("/")[2])).sort((a, b) => a - b);
    assert.equal(new Set(seqs).size, 20);
    assert.deepEqual(seqs, Array.from({ length: 20 }, (_, i) => i + 4));
  });

  await check("snapshot: house goods + installation + delivery; seller items listed outside the totals", async () => {
    const id = await mkOrder({ state: "Delhi", shipping: 99, house: [[2360, 590]], vendorItems: [4999] });
    const x = await inv.issueCustomerInvoice(id, { at: apr1 });
    const s = x.snapshot;
    assert.equal(s.intraState, false);
    assert.deepEqual(s.placeOfSupply, { state: "Delhi", code: "07" });
    assert.deepEqual(s.lines.map((l) => [l.kind, l.hsn, l.amount]), [["goods", "8708", 2360], ["installation", "998714", 590], ["delivery", "996812", 99]]);
    assert.equal(s.totals.amount, 2360 + 590 + 99);
    assert.equal(s.lines[0].igst, 360);
    assert.equal(s.order.total, 2360 + 590 + 99 + 4999);
    assert.deepEqual(s.sellerItems, [{ title: "Dashcam", variant: null, qty: 1, amount: 4999, seller: "Indus Enterprises" }]);
    assert.equal(s.supplier.gstin, COMPANY.INVOICE_GSTIN);
    assert.equal(s.supplier.legalName, COMPANY.INVOICE_LEGAL_NAME);
    assert.equal(s.supplier.address, COMPANY.INVOICE_ADDRESS);
    assert.equal(s.supplier.state, "Karnataka");
    assert.equal(s.amountInWords, "Rupees Three Thousand Forty-Nine Only");
    // Reprint reads the frozen copy.
    const again = await inv.adminInvoiceFor(id);
    assert.equal(again.state, "issued");
    assert.deepEqual(again.invoice.snapshot, s);
  });

  await check("no invoice for: seller-only order with free delivery, cancelled order; placed order is pending", async () => {
    const counter = async () => (await db.sql("SELECT coalesce(sum(last_no), 0)::int AS n FROM invoice_series"))[0].n;
    const before = await counter();
    assert.equal(await inv.issueCustomerInvoice(await mkOrder({ house: [], shipping: 0, vendorItems: [999] })), null);
    assert.equal(await inv.issueCustomerInvoice(await mkOrder({ status: "cancelled" })), null);
    const placed = await mkOrder({ status: "placed" });
    assert.equal((await inv.adminInvoiceFor(placed)).state, "pending");
    assert.equal(await counter(), before, "no number was taken for orders without an invoice");
  });

  await check("a confirmed order without an invoice gets one on first view (customer must own it)", async () => {
    const id = await mkOrder();
    await db.sql("INSERT INTO customers (id, name, mobile) VALUES ('cus_a','A','9111111111'), ('cus_b','B','9222222222')");
    await db.sql("UPDATE orders SET customer_id = 'cus_a' WHERE id = $1", [id]);
    const number = (await db.sql("SELECT number FROM orders WHERE id = $1", [id]))[0].number;
    assert.equal(await inv.customerInvoiceFor("cus_b", number), null);
    assert.deepEqual(await inv.customerInvoiceFor("cus_a", number), { state: "waiting", orderNumber: number }, "nothing before delivery");
    assert.equal((await inv.adminInvoiceFor(id)).state, "issued", "the admin has it from confirmation");
    assert.equal((await inv.customerInvoiceFor("cus_a", number)).state, "waiting", "also when it exists already");
    await db.sql("UPDATE orders SET house_delivered_at = now() WHERE id = $1", [id]);
    assert.equal(await inv.customerInvoiceFor("cus_b", number), null);
    const mine = await inv.customerInvoiceFor("cus_a", number);
    assert.equal(mine.state, "issued");
    assert.match(mine.invoice.number, new RegExp(`^RZP/${gst.financialYear(new Date()).slice(2)}/\\d{5}$`));
  });

  await check("not registered for GST (a detail missing, or a wrong GSTIN): a receipt, no number used, no word about tax", async () => {
    const counter = async () => (await db.sql("SELECT coalesce(sum(last_no), 0)::int AS n FROM invoice_series"))[0].n;
    const before = await counter();
    const set = (over) => { for (const [k, v] of Object.entries({ ...COMPANY, ...over })) process.env[k] = v; };
    const ids = [];
    try {
      for (const over of [{ INVOICE_LEGAL_NAME: "" }, { INVOICE_GSTIN: "" }, { INVOICE_ADDRESS: " " }, { INVOICE_GSTIN: "29AAAAA0000A1ZX" }]) {
        set(over);
        const id = await mkOrder({ shipping: 99, house: [[2360, 590]], vendorItems: [500] });
        ids.push(id);
        await db.sql("UPDATE orders SET payment_method = 'cod', discount = 100, coupon_code = 'NEW100', total = total - 100 WHERE id = $1", [id]);
        logs.length = 0;
        const mailed = await mail.onOrderConfirmedMessages(id);
        assert.equal(mailed.invoice, null, JSON.stringify(over));
        assert.equal(mailed.email.status, "dev", "the order is still confirmed to the customer");
        const email = logs.find((l) => l.startsWith("[mail:dev]"));
        assert.ok(email.includes("Your bill will be in My orders once your order is delivered.") && !/\bGST|tax invoice/i.test(email), email);
        const { state, receipt } = await inv.adminInvoiceFor(id);
        assert.equal(state, "receipt");
        assert.deepEqual([receipt.subtotal, receipt.delivery, receipt.discount, receipt.couponCode, receipt.total], [3450, 99, 100, "NEW100", 3449]);
        assert.deepEqual(receipt.items.map((i) => [i.title, i.qty, i.amount, i.seller]), [["Seat covers", 1, 2950, null], ["Dashcam", 1, 500, "Indus Enterprises"]]);
        assert.match(receipt.payment, /Cash on delivery: pay/);
        assert.ok(!/gst|hsn|tax/i.test(JSON.stringify(receipt)), "nothing on it is about tax");
      }
      assert.equal(await inv.issueMissingInvoices(), 0);
    } finally {
      set({});
    }
    // Registered now: those orders keep their receipt, and the next one gets an invoice.
    assert.equal(await inv.issueMissingInvoices(), 0);
    for (const id of ids) {
      assert.equal(await inv.issueCustomerInvoice(id), null);
      assert.equal((await inv.adminInvoiceFor(id)).state, "receipt");
    }
    assert.equal(await counter(), before, "no number was taken");
    const next = await mkOrder();
    assert.equal((await inv.adminInvoiceFor(next)).state, "issued");
    const failed = await mkOrder();
    assert.equal(await inv.issueMissingInvoices(), 1, "one whose issue failed is caught up");
    assert.equal((await inv.adminInvoiceFor(failed)).state, "issued");
  });

  await check("a coupon is spread to the last rupee, whatever the lines (up to 99%)", async () => {
    for (const [house, off] of [[[[1000, 0], [1000, 0], [1, 0]], 1980], [[[333, 100], [7, 0], [1, 0]], 436], [[[999, 0]], 989], [[[5, 0], [5, 0], [5, 0]], 1]]) {
      const id = await mkOrder({ house, shipping: 149 });
      await db.sql("UPDATE orders SET discount = $2, coupon_code = 'TEST', total = total - $2 WHERE id = $1", [id, off]);
      const { snapshot: s } = await inv.issueCustomerInvoice(id, { at: apr1 });
      assert.equal(s.totals.amount, s.order.total, "the bill is what was paid");
      assert.equal(s.lines.reduce((n, l) => n + (l.discount ?? 0), 0), off);
      for (const l of s.lines) assert.ok(l.amount >= 0 && l.taxable + l.cgst + l.sgst + l.igst === l.amount);
    }
  });

  process.stdout.write("3b. Sellers' bills\n");
  const PICKUP = { line1: "5 Shop Road", line2: null, city: "New Delhi", state: "Delhi", pincode: "110001" };
  // Made-up and valid. Two sellers and Riderzpro use the first one at the same time.
  const SHARED = COMPANY.INVOICE_GSTIN;
  const mkVendor = async (id, tax, { status = "approved", pickup = PICKUP } = {}) =>
    db.sql(
      `INSERT INTO vendors (id, email, mobile, password_hash, full_name, business_type, status, store_name, onboarding)
       VALUES ($1,$2,$3,'x','Seller','Partnership',$4,$5,$6)`,
      [id, `${id}@example.test`, `8${String(++n).padStart(9, "0")}`, status, `Shop ${id}`, JSON.stringify({ ...(tax ? { tax } : {}), shipping: { pickup } })],
    );
  const registered = (gstin = SHARED) => ({ gstExempt: false, gstin, legalName: "Example Seller Firm", tradeName: "Unused Trade Name" });
  /** An order with a part per [vendor, prices]; answers the parts' ids. */
  const mkParts = async (parts, { state = "Delhi", status = "accepted", customer = null, shipping = 0 } = {}) => {
    const order = await mkOrder({ house: [], shipping, state });
    const total = parts.flatMap(([, prices]) => prices).reduce((a, b) => a + b, 0);
    await db.sql("UPDATE orders SET customer_id = $2, subtotal = $3, total = $3 + shipping WHERE id = $1", [order, customer, total]);
    const ids = [];
    for (const [vendor, prices] of parts) {
      const part = `vor_${order}_${vendor}`;
      await db.sql("INSERT INTO vendor_orders (id, order_id, vendor_id, subtotal, commission_rate, status, accepted_at) VALUES ($1,$2,$3,$4,10,$5, CASE WHEN $5 = 'new' THEN NULL ELSE now() END)", [part, order, vendor, prices.reduce((a, b) => a + b, 0), status]);
      for (const [i, price] of prices.entries()) {
        await db.sql("INSERT INTO order_items (id, order_id, vendor_order_id, product_kind, product_ref, title, unit_price, qty, line_total, hsn, gst_rate) VALUES ($1,$2,$3,'vendor','vp_x',$4,$5,1,$5,'8708',18)", [`itm_${part}_${i}`, order, part, `Item ${i}`, price]);
      }
      ids.push(part);
    }
    return { order, ids, number: (await db.sql("SELECT number FROM orders WHERE id = $1", [order]))[0].number };
  };
  await mkVendor("ven_a", registered());
  await mkVendor("ven_b", registered());

  await check("two sellers and Riderzpro on one GSTIN: every number is unique, each series has no gaps, 16 characters at most", async () => {
    const parts = [];
    for (let i = 0; i < 12; i++) parts.push(...(await mkParts([["ven_a", [1000 + i]], ["ven_b", [500]]])).ids);
    const own = [];
    for (let i = 0; i < 5; i++) own.push(await mkOrder());
    const [made, mine] = await Promise.all([
      // Each part asked for twice at once: one bill.
      Promise.all([...parts, ...parts].map((id) => bills.issueSellerBill(id, { at: apr1 }))),
      Promise.all(own.map((id) => inv.issueCustomerInvoice(id, { at: apr1 }))),
    ]);
    const numbers = made.map((m) => m.invoice.number);
    assert.deepEqual(numbers.slice(0, 24), numbers.slice(24), "the same bill for the same part");
    const all = [...numbers.slice(0, 24), ...mine.map((m) => m.number)];
    assert.equal(new Set(all).size, 29);
    for (const x of all) assert.match(x, /^(RZP|S[0-9A-Z]{2,3})\/27-28\/\d{5}$/);
    for (const x of all) assert.ok(x.length <= 16);
    assert.ok(made.every((m) => m.invoice.snapshot.supplier.gstin === SHARED));
    for (const v of ["ven_a", "ven_b"]) {
      const rows = await db.sql("SELECT seq, split_part(number, '/', 1) AS prefix FROM seller_bills WHERE vendor_id = $1 ORDER BY seq", [v]);
      assert.deepEqual(rows.map((r) => r.seq), Array.from({ length: 12 }, (_, i) => i + 1));
      assert.equal(new Set(rows.map((r) => r.prefix)).size, 1, "one prefix per seller");
    }
    const next = await bills.issueSellerBill((await mkParts([["ven_a", [10]]])).ids[0], { at: mar31 });
    assert.match(next.invoice.number, /^S0\d\/26-27\/00001$/, "each year its own series");
    assert.deepEqual([gst.sellerPrefix(1), gst.sellerPrefix(36), gst.sellerPrefix(46655)], ["S01", "S10", "SZZZ"]);
    assert.equal(gst.formatInvoiceNumber("2026-27", 99999, "SZZZ").length, 16);
  });

  await check("the seller's own details, the store name first, tax split by the GSTIN's state; nothing of Riderzpro", async () => {
    const [far] = (await mkParts([["ven_a", [1000, 999]]])).ids; // registered in Karnataka, sent to Delhi
    const s = (await bills.issueSellerBill(far)).invoice.snapshot;
    assert.deepEqual([s.supplier.tradeName, s.supplier.legalName, s.supplier.state, s.intraState], ["Shop ven_a", "Example Seller Firm", "Karnataka", false]);
    assert.equal(s.totals.amount, 1999);
    assert.equal(s.totals.taxable + s.totals.igst, 1999);
    assert.ok(!JSON.stringify(s).includes(COMPANY.INVOICE_LEGAL_NAME) && !JSON.stringify(s).includes("Riderzpro"));
    const [near] = (await mkParts([["ven_a", [1000]]], { state: "Karnataka" })).ids;
    const t = (await bills.issueSellerBill(near)).invoice.snapshot;
    assert.deepEqual([t.intraState, t.totals.cgst, t.totals.sgst, t.placeOfSupply.code], [true, 76, 76, "29"]);
    // Frozen: a later change of the seller's details changes nothing on it.
    await db.sql("UPDATE vendors SET store_name = 'Renamed' WHERE id = 'ven_a'");
    assert.equal((await bills.vendorSellerBill("ven_a", far)).invoice.snapshot.supplier.tradeName, "Shop ven_a");
    await db.sql("UPDATE vendors SET store_name = 'Shop ven_a' WHERE id = 'ven_a'");
  });

  await check("not registered: bill of supply without tax. Not checked yet: a receipt, no number used. Details missing: no bill, and what is missing", async () => {
    await mkVendor("ven_exempt", { gstExempt: true, gstin: null, legalName: "Example Exempt", tradeName: null });
    await mkVendor("ven_new", registered(), { status: "submitted" });
    await mkVendor("ven_none", null);
    await mkVendor("ven_gap", { ...registered("29AAAAA0000A1ZX"), legalName: " " });
    const { ids } = await mkParts([["ven_exempt", [1000]], ["ven_new", [1000]], ["ven_none", [1000]], ["ven_gap", [1000]]]);
    const made = [];
    for (const id of ids) made.push(await bills.issueSellerBill(id, { at: apr1 }));
    assert.deepEqual(made.slice(0, 3).map((m) => m.kind), ["supply", "receipt", "receipt"]);
    assert.match(made[0].invoice.number, /^S\w+\/27-28\/00001$/);
    for (const m of made.slice(0, 3)) {
      const { totals, supplier, lines } = m.invoice.snapshot;
      assert.deepEqual([totals.cgst + totals.sgst + totals.igst, totals.amount, supplier.gstin, lines[0].gstRate], [0, 1000, "", 0]);
    }
    assert.equal(made[1].invoice.number, made[2].invoice.number, "a receipt carries the order's number");
    assert.deepEqual(made[3], { missing: ["the legal name on your GST certificate", "a valid GSTIN"] });
    const found = await bills.vendorSellerBill("ven_gap", ids[3]);
    assert.equal(found.state, "incomplete");
    assert.equal((await db.sql("SELECT count(*)::int AS c FROM seller_bill_series WHERE vendor_id IN ('ven_new','ven_none','ven_gap')"))[0].c, 0);
    // Filled in later: housekeeping makes it.
    await db.sql("UPDATE vendors SET onboarding = $1 WHERE id = 'ven_gap'", [JSON.stringify({ tax: registered(), shipping: { pickup: PICKUP } })]);
    await bills.issueMissingSellerBills();
    assert.equal((await bills.vendorSellerBill("ven_gap", ids[3])).kind, "invoice");
  });

  await check("who and when: the seller once accepted, the customer once that part is delivered, nobody else; the app the same", async () => {
    const { order, ids: [a, b], number } = await mkParts([["ven_a", [1000]], ["ven_b", [700]]], { status: "new", customer: "cus_a", shipping: 149 });
    const set = (id, status, more = "") => db.sql(`UPDATE vendor_orders SET status = $2${more} WHERE id = $1`, [id, status]);
    const mine = (part) => bills.customerSellerBill("cus_a", number, part);
    assert.equal((await bills.vendorSellerBill("ven_a", a)).state, "pending", "not before accepting");
    assert.equal((await mine(a)).state, "pending");
    await set(a, "accepted");
    const copy = await bills.vendorSellerBill("ven_a", a);
    assert.equal(copy.state, "issued");
    assert.equal(await bills.vendorSellerBill("ven_b", a), null, "another seller");
    assert.equal(await bills.adminSellerBill("ord_other", a), null);
    assert.equal((await bills.adminSellerBill(order, a)).state, "issued");
    for (const s of ["accepted", "packed", "shipped"]) {
      await set(a, s);
      assert.deepEqual(await mine(a), { state: "waiting", orderNumber: number }, s);
      const seen = JSON.stringify(await app.appInvoice("cus_a", number));
      assert.ok(!seen.includes(copy.invoice.number) && seen.includes('"state":"pending"'), "nor in the app");
    }
    await set(a, "delivered", ", delivered_at = now()");
    assert.deepEqual((await mine(a)).invoice, copy.invoice, "the very same document");
    assert.equal(await bills.customerSellerBill("cus_b", number, a), null, "another customer");
    assert.equal((await mine(b)).state, "pending", "the other seller's part on its own");
    const inApp = await app.appInvoice("cus_a", number);
    assert.equal(inApp.state, "pending", "Riderzpro's bill for the delivery charge comes when the whole order is done");
    assert.deepEqual(inApp.bills.map((x) => [x.key, x.state, x.invoice?.number ?? null]), [["house", "pending", null], [a, "issued", copy.invoice.number], [b, "pending", null]]);
    await assert.rejects(app.appInvoice("cus_b", number), (e) => e.status === 404);
    await set(a, "returned", ", returned_at = now()");
    assert.equal((await mine(a)).mark.state, "returned");
    // Accepted, billed, then cancelled: marked for the seller; the customer never got it.
    await set(b, "accepted");
    await bills.issueSellerBill(b);
    await set(b, "cancelled", ", cancelled_at = now()");
    assert.equal((await bills.vendorSellerBill("ven_b", b)).mark.state, "cancelled");
    assert.equal((await mine(b)).state, "none");
    // Cancelled before any bill: none, and no number is used.
    const { ids: [c] } = await mkParts([["ven_b", [5]]], { status: "cancelled" });
    assert.equal((await bills.vendorSellerBill("ven_b", c)).state, "none");
  });

  await check("one seller and nothing of Riderzpro's: an installed app shows that seller's bill, once delivered", async () => {
    const tax = await mkParts([["ven_a", [1000]]], { customer: "cus_a" });
    assert.equal((await app.appInvoice("cus_a", tax.number)).state, "pending");
    await db.sql("UPDATE vendor_orders SET status = 'delivered', delivered_at = now() WHERE id = $1", [tax.ids[0]]);
    await db.sql("UPDATE orders SET status = 'completed' WHERE id = $1", [tax.order]);
    const a = await app.appInvoice("cus_a", tax.number);
    assert.deepEqual([a.state, a.invoice.supplier.tradeName, a.invoice.totals.amount], ["issued", "Shop ven_a", 1000]);
    const exempt = await mkParts([["ven_exempt", [800]]], { customer: "cus_a", status: "delivered" });
    await db.sql("UPDATE orders SET status = 'completed' WHERE id = $1", [exempt.order]);
    const e = await app.appInvoice("cus_a", exempt.number);
    assert.deepEqual([e.state, e.receipt.total, e.receipt.from.name], ["none", 800, "Example Exempt"]);
    assert.ok(!/gst|tax/i.test(JSON.stringify(e.receipt)));
  });

  await check("the panel of Riderzpro's own seller: its orders only; a cancelled one's bill is marked", async () => {
    const id = await mkOrder({ status: "placed" });
    assert.equal((await inv.houseInvoiceFor(id)).state, "pending");
    await db.sql("UPDATE orders SET status = 'confirmed' WHERE id = $1", [id]);
    const made = await inv.houseInvoiceFor(id);
    assert.deepEqual([made.state, made.mark], ["issued", null]);
    await db.sql("UPDATE orders SET status = 'cancelled' WHERE id = $1", [id]);
    assert.equal((await inv.houseInvoiceFor(id)).mark.state, "cancelled");
    const { order } = await mkParts([["ven_a", [10]]], { shipping: 149 });
    assert.equal(await inv.houseInvoiceFor(order), null, "nothing of Riderzpro's in it");
  });

  process.stdout.write("4. Order messages (console provider)\n");
  await check("onOrderConfirmedMessages: invoice + email + SMS once; repeats send nothing", async () => {
    const id = await mkOrder();
    logs.length = 0;
    const first = await mail.onOrderConfirmedMessages(id);
    const second = await mail.onOrderConfirmedMessages(id);
    assert.match(first.invoice, /^RZP\//);
    assert.equal(second.invoice, first.invoice);
    assert.equal(first.email.status, "dev");
    assert.equal(first.sms.status, "dev");
    assert.equal(second.email.status, "dev");
    assert.equal(second.email.repeat, true);
    assert.equal(second.sms.repeat, true);
    assert.equal(logs.filter((l) => l.startsWith("[mail:dev]")).length, 1);
    const smsLines = logs.filter((l) => l.startsWith("[sms:dev]"));
    assert.equal(smsLines.length, 1);
    const number = (await db.sql("SELECT number FROM orders WHERE id = $1", [id]))[0].number;
    assert.ok(smsLines[0].includes(`Thanks! Riderzpro order ${number} for Rs 1099 is confirmed. Track: riderzpro.com/account/orders`));
    const mailLine = logs.find((l) => l.startsWith("[mail:dev]"));
    assert.ok(mailLine.includes("Your bill will be in My orders once your order is delivered."));
    assert.ok(!mailLine.includes("/invoice") && !mailLine.includes(first.invoice), "no bill before delivery");
    assert.equal(sent.length, 0, "nothing reached the network");
    const log = await db.sql("SELECT kind, channel, status FROM message_log WHERE order_id = $1 ORDER BY kind", [id]);
    assert.deepEqual(log.map((r) => [r.kind, r.channel, r.status]), [["order_confirmation", "email", "dev"], ["order_confirmed", "sms", "dev"]]);
  });

  await check("email HTML escapes customer text; no email address → skipped", async () => {
    const o = { id: "x", number: "RZP-ABC123", status: "confirmed", customer_name: "<b>Ravi</b>", customer_phone: "9123456780", customer_email: null, account_email: null, address: "1 <script>", city: "B", state: "Karnataka", pincode: "560001", subtotal: 100, shipping: 0, total: 100, created_at: new Date() };
    const m = mail.confirmationEmail(o, [{ title: "A & B", variant: null, qty: 1, unit_price: 100, install_price: 0, line_total: 100, seller: null }]);
    assert.ok(!m.html.includes("<script>") && !m.html.includes("<b>Ravi"));
    assert.ok(m.html.includes("A &amp; B"));
    const id = await mkOrder({ email: null });
    assert.equal((await mail.sendOrderConfirmation(id)).reason, "no_email");
  });

  await check("a failed send is tried again; a sent one is not", async () => {
    process.env.OTP_SEND_IN_DEV = "true";
    process.env.RESEND_API_KEY = "re_test_fake";
    process.env.ORDERS_EMAIL_FROM = "Riderzpro Orders <orders@example.test>";
    try {
      const id = await mkOrder();
      fetchAnswer = () => new Response("{}", { status: 500 });
      sent.length = 0;
      assert.equal((await mail.sendOrderConfirmation(id)).status, "failed");
      fetchAnswer = () => new Response(JSON.stringify({ id: "email_123" }), { status: 200 });
      const ok2 = await mail.sendOrderConfirmation(id);
      assert.deepEqual([ok2.status, ok2.providerId], ["sent", "email_123"]);
      assert.equal((await mail.sendOrderConfirmation(id)).repeat, true);
      assert.equal(sent.length, 2);
      const body = JSON.parse(sent[1].init.body);
      assert.equal(sent[1].url, "https://api.resend.com/emails");
      assert.deepEqual(body.to, ["buyer@example.test"]);
      assert.equal(body.from, "Riderzpro Orders <orders@example.test>");
      assert.ok(body.html && body.text);
      assert.ok(!logs.some((l) => l.includes("re_test_fake")), "the key never reaches the logs");
      const row = (await db.sql("SELECT status, provider_id, attempts FROM message_log WHERE order_id = $1", [id]))[0];
      assert.deepEqual([row.status, row.provider_id, row.attempts], ["sent", "email_123", 2]);
    } finally {
      for (const k of ["OTP_SEND_IN_DEV", "RESEND_API_KEY", "ORDERS_EMAIL_FROM"]) delete process.env[k];
      fetchAnswer = () => new Response(JSON.stringify({ id: "fake_1" }), { status: 200 });
    }
  });

  await check("MSG91 without a template id skips the SMS with a note; with one it uses the Flow API", async () => {
    process.env.OTP_SEND_IN_DEV = "true";
    process.env.MSG91_AUTH_KEY = "msg91_fake";
    try {
      sent.length = 0;
      logs.length = 0;
      const r = await msg.sendTemplateSms("rider_arriving", "+91 91234 56780", ["RZP-ABC123", "7", "4821"]);
      assert.deepEqual([r.status, r.reason], ["skipped", "no_template"]);
      assert.ok(logs.some((l) => l.includes("no MSG91 template id for rider_arriving")));
      assert.equal(sent.length, 0);
      process.env.MSG91_TEMPLATE_RIDER_ARRIVING = "tmpl_arriving";
      fetchAnswer = () => new Response(JSON.stringify({ type: "success", message: "req_9" }), { status: 200 });
      const r2 = await msg.sendTemplateSms("rider_arriving", "9123456780", ["RZP-ABC123", "7", "4821"]);
      assert.deepEqual([r2.status, r2.providerId], ["sent", "req_9"]);
      assert.equal(sent[0].url, "https://control.msg91.com/api/v5/flow");
      assert.deepEqual(JSON.parse(sent[0].init.body), {
        template_id: "tmpl_arriving",
        short_url: "0",
        recipients: [{ mobiles: "919123456780", var1: "RZP-ABC123", var2: "7", var3: "4821" }],
      });
    } finally {
      for (const k of ["OTP_SEND_IN_DEV", "MSG91_AUTH_KEY", "MSG91_TEMPLATE_RIDER_ARRIVING"]) delete process.env[k];
    }
  });

  await check("template texts (docs/team/Amrutha_work.md)", () => {
    assert.equal(msg.fillTemplate("rider_arriving", ["RZP-ABC123", "7", "4821"]), "Your Riderzpro order RZP-ABC123 is arriving in about 7 minutes. Delivery code: 4821.");
    assert.equal(msg.fillTemplate("rider_arrived", ["RZP-ABC123", "4821"]), "Your Riderzpro rider has arrived with order RZP-ABC123. Share code 4821 only after you get the parcel.");
    assert.equal(msg.fillTemplate("rider_offer", ["Gurugram"]), "New Riderzpro delivery near Gurugram. Open the rider app to accept.");
  });

  await check("rider alerts: unknown job is skipped without sending", async () => {
    assert.equal((await msg.smsRiderArriving("job_nope", { minutes: 5 })).reason, "no_job");
    assert.equal((await msg.smsRiderArrived("job_nope")).reason, "no_job");
    assert.equal((await msg.smsRiderOffer("job_nope")).reason, "no_job");
  });

  await check("rider alerts on a real job: customer gets arriving/arrived with the code, rider gets the offer, each once", async () => {
    const id = await mkOrder({ state: "Delhi" });
    await db.sql(
      `INSERT INTO riders (id, mobile, name, city, vehicle_type, status, consent_version, consented_at)
       VALUES ('rdr_t','9811111111','Saroj','Gurugram','bicycle','approved','v1',now())`,
    );
    await db.sql(
      `INSERT INTO rider_jobs (id, order_id, rider_id, pickup_name, pickup_address, drop_name, drop_address, drop_phone, city, earning, delivery_code, created_by)
       VALUES ('job_t',$1,'rdr_t','Riderzpro','Hub','Ravi','12 MG Road','9123456780','Gurugram',60,'4821','admin')`,
      [id],
    );
    const number = (await db.sql("SELECT number FROM orders WHERE id = $1", [id]))[0].number;
    logs.length = 0;
    assert.equal((await msg.smsRiderArriving("job_t", { minutes: 6.6 })).status, "dev");
    assert.equal((await msg.smsRiderArriving("job_t", { minutes: 3 })).repeat, true);
    assert.equal((await msg.smsRiderArrived("job_t")).status, "dev");
    assert.equal((await msg.smsRiderOffer("job_t")).status, "dev");
    const lines = logs.filter((l) => l.startsWith("[sms:dev]"));
    assert.deepEqual(lines, [
      `[sms:dev] to 9123456780 (rider_arriving): Your Riderzpro order ${number} is arriving in about 7 minutes. Delivery code: 4821.`,
      `[sms:dev] to 9123456780 (rider_arrived): Your Riderzpro rider has arrived with order ${number}. Share code 4821 only after you get the parcel.`,
      "[sms:dev] to 9811111111 (rider_offer): New Riderzpro delivery near Gurugram. Open the rider app to accept.",
    ]);
  });

  await check("deleting an order: gone with everything on it, its numbered bills stay and the numbers run on; not while someone is owed", async () => {
    const { deleteOrder } = await import("@/lib/server/order-delete");
    const count = async (table, where, v) => (await db.sql(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, [v]))[0].n;
    const { order, ids, number } = await mkParts([["ven_a", [700]]], { shipping: 40 });
    const own = await inv.issueCustomerInvoice(order, { at: apr1 });
    const theirs = (await bills.issueSellerBill(ids[0], { at: apr1 })).invoice;
    await db.sql("UPDATE vendor_orders SET status = 'delivered', delivered_at = now() WHERE id = $1", [ids[0]]);
    await assert.rejects(deleteOrder("t", order, "::1"), (e) => e.status === 409 && e.code === "seller_owed");
    assert.equal(await count("orders", "id = $1", order), 1, "a refusal changes nothing");
    assert.equal(await count("customer_invoices", "order_id = $1", order), 1);
    await db.sql("UPDATE vendor_orders SET payout_id = 'pay_x' WHERE id = $1", [ids[0]]);
    await db.sql("INSERT INTO rider_jobs (id, order_id, rider_id, status, pickup_name, pickup_address, drop_name, drop_address, drop_phone, city, earning, delivery_code, created_by) VALUES ('job_del',$1,'rdr_t','picked_up','R','H','R','M','9123456780','Delhi',60,'4821','admin')", [order]);
    await assert.rejects(deleteOrder("t", order, "::1"), (e) => e.code === "rider" && /on the way/.test(e.message));
    await db.sql("UPDATE rider_jobs SET status = 'delivered' WHERE id = 'job_del'");
    await assert.rejects(deleteOrder("t", order, "::1"), (e) => e.code === "rider" && /paid/.test(e.message));
    await db.sql("UPDATE rider_jobs SET earning = 0 WHERE id = 'job_del'");
    assert.deepEqual(await deleteOrder("t", order, "::1"), { number });
    for (const [table, where] of [["orders", "id = $1"], ["vendor_orders", "order_id = $1"], ["order_items", "order_id = $1"], ["rider_jobs", "order_id = $1"]]) assert.equal(await count(table, where, order), 0, table);
    assert.equal(await count("customer_invoices", "order_id IS NULL AND number = $1", own.number), 1);
    assert.equal(await count("seller_bills", "vendor_order_id IS NULL AND number = $1", theirs.number), 1);
    const seq = (x) => Number(x.split("/")[2]);
    assert.equal(seq((await inv.issueCustomerInvoice(await mkOrder(), { at: apr1 })).number), seq(own.number) + 1);
    // Two at once: one deletes it, the other hears that it is gone.
    const twice = await mkOrder();
    const both = await Promise.allSettled([deleteOrder("t", twice, "::1"), deleteOrder("t", twice, "::1")]);
    assert.deepEqual(both.map((x) => x.status).sort(), ["fulfilled", "rejected"]);
  });

  process.stdout.write("5. Sign-in codes (otp.ts)\n");
  await check("console code, then send + verify; wrong code refused; code single-use", async () => {
    logs.length = 0;
    await otp.sendOtp({ vendorId: null, channel: "mobile", target: "9123456780", purpose: "customer_login" });
    const line = logs.find((l) => l.startsWith("[otp:dev] customer_login code for mobile 9123456780: "));
    assert.ok(line, "console code printed in the same format");
    const code = line.slice(-6);
    await assert.rejects(otp.checkOtp({ target: "9123456780", purpose: "customer_login", code: code === "000000" ? "111111" : "000000" }), /not right/);
    await otp.checkOtp({ target: "9123456780", purpose: "customer_login", code });
    await assert.rejects(otp.checkOtp({ target: "9123456780", purpose: "customer_login", code }), /expired/);
    await assert.rejects(otp.sendOtp({ vendorId: null, channel: "mobile", target: "9123456780", purpose: "customer_login" }), /wait 30 seconds/);
  });

  await check("provider requests unchanged: Resend (RESEND_FROM alias), MSG91 OTP API, Twilio", async () => {
    process.env.OTP_SEND_IN_DEV = "true";
    try {
      process.env.RESEND_API_KEY = "re_fake";
      process.env.RESEND_FROM = "Riderzpro <codes@example.test>";
      sent.length = 0;
      await otp.sendOtp({ vendorId: null, channel: "email", target: "a@example.test", purpose: "customer_login" });
      assert.equal(sent[0].url, "https://api.resend.com/emails");
      const body = JSON.parse(sent[0].init.body);
      assert.deepEqual(Object.keys(body), ["from", "to", "subject", "text"]);
      assert.equal(body.from, "Riderzpro <codes@example.test>");
      assert.match(body.subject, /^Your Riderzpro code: \d{6}$/);
      assert.match(body.text, /^\d{6} is your Riderzpro sign-in code\. It expires in 10 minutes\. Do not share it with anyone\.$/);
      assert.equal(sent[0].init.headers.Authorization, "Bearer re_fake");

      process.env.MSG91_AUTH_KEY = "m_fake";
      process.env.MSG91_OTP_TEMPLATE_ID = "otp_tmpl";
      sent.length = 0;
      await otp.sendOtp({ vendorId: null, channel: "mobile", target: "9811111111", purpose: "rider_login" });
      const u = new URL(sent[0].url);
      assert.equal(u.origin + u.pathname, "https://control.msg91.com/api/v5/otp");
      assert.deepEqual([u.searchParams.get("template_id"), u.searchParams.get("mobile"), u.searchParams.get("otp_expiry")], ["otp_tmpl", "919811111111", "10"]);
      assert.match(u.searchParams.get("otp"), /^\d{6}$/);
      assert.equal(sent[0].init.headers.authkey, "m_fake");

      // MSG91 key without the OTP template: codes fall back to Twilio, as before.
      delete process.env.MSG91_OTP_TEMPLATE_ID;
      process.env.TWILIO_ACCOUNT_SID = "AC_fake";
      process.env.TWILIO_AUTH_TOKEN = "t_fake";
      process.env.TWILIO_FROM = "+10000000000";
      sent.length = 0;
      await otp.sendOtp({ vendorId: null, channel: "mobile", target: "9822222222", purpose: "rider_login" });
      assert.equal(sent[0].url, "https://api.twilio.com/2010-04-01/Accounts/AC_fake/Messages.json");
      const form = new URLSearchParams(String(sent[0].init.body));
      assert.deepEqual([form.get("To"), form.get("From")], ["+919822222222", "+10000000000"]);
      assert.match(form.get("Body"), /^\d{6} is your Riderzpro rider sign-in code\./);

      // A refusal still answers 502 otp_failed and logs only the status.
      fetchAnswer = () => new Response("secret echo", { status: 401 });
      logs.length = 0;
      await assert.rejects(otp.sendOtp({ vendorId: null, channel: "mobile", target: "9833333333", purpose: "rider_login" }), (e) => e.status === 502 && e.code === "otp_failed");
      assert.ok(logs.includes("[otp] mobile provider answered 401"));
      assert.ok(!logs.some((l) => l.includes("secret echo") || l.includes("t_fake")));
    } finally {
      for (const k of ["OTP_SEND_IN_DEV", "RESEND_API_KEY", "RESEND_FROM", "MSG91_AUTH_KEY", "MSG91_OTP_TEMPLATE_ID", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM"]) delete process.env[k];
    }
  });

  process.stdout.write(`\nAll ${passed} checks passed.\n`);
} finally {
  process.chdir(tmpdir());
  rmSync(dir, { recursive: true, force: true });
}
process.exit(0);
