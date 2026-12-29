import type { Receipt } from "@contract";
import { billsOf, receiptHtml } from "./invoiceHtml";

const receipt: Receipt = {
  number: "RZP-ABC234", placedAt: "2026-12-23T10:00:00.000Z",
  from: { name: "Riderzpro", email: "help@example.test", phone: "+91 90000 00000" },
  buyer: { name: "<b>Asha</b>", phone: "9000000000", address: "12 MG Road", city: "Delhi", state: "Delhi", pincode: "110001" },
  items: [{ title: "Cover & bag", variant: "Black", qty: 2, unitPrice: 500, installPrice: 0, amount: 1000, seller: "A <shop>" }],
  subtotal: 1000, delivery: 149, discount: 100, couponCode: "NEW100", total: 1049, payment: "Paid online on 23 Dec 2026",
};

test("the printed receipt has the amounts and nothing about tax, and shows typed text as text", () => {
  const html = receiptHtml(receipt);
  for (const part of ["Order receipt", "RZP-ABC234", "Cover &amp; bag", "Sold by A &lt;shop&gt;", "Coupon NEW100", "1,049", "Paid online"]) expect(html).toContain(part);
  expect(html).not.toMatch(/gst|hsn|tax/i);
  expect(html).not.toContain("<b>Asha");
});

test("a cancelled bill says so in print, and an older server's answer is still one bill", () => {
  expect(receiptHtml(receipt, { state: "cancelled", at: null })).toContain("Cancelled");
  expect(billsOf({ state: "none", receipt })).toEqual([{ key: "house", seller: "Riderzpro", state: "issued", receipt }]);
  expect(billsOf({ state: "pending" })).toHaveLength(1);
  expect(billsOf({ state: "none" })).toEqual([]);
});
