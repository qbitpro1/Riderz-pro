import { percentOff, rupees } from "./money";

test.each([
  [0, "₹0"],
  [999, "₹999"],
  [2499, "₹2,499"],
  [124999, "₹1,24,999"],
  [12345678, "₹1,23,45,678"],
  [-149, "−₹149"],
])("rupees(%i)", (n, text) => expect(rupees(n)).toBe(text));

test("percentOff rounds down and never invents a saving", () => {
  expect(percentOff(2499, 4999)).toBe(50);
  expect(percentOff(999, 1000)).toBeNull();
  expect(percentOff(1000, 1000)).toBeNull();
  expect(percentOff(1200, 1000)).toBeNull();
  expect(percentOff(1000, null)).toBeNull();
});
