/**
 * An order's number: "RZP-103001", counting up. Orders from before the counter (30 Dec 2026) have letters in theirs ("RZP-W3KKW7").
 * Client-safe.
 */
export const ORDER_NUMBER = /^RZP-[A-Z0-9]{6}$/;
export const ORDER_NUMBER_HINT = "Order numbers look like RZP-103001";
