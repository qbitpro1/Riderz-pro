import { redirectSystemPath } from "@/app/+native-intent";
import { safe } from "./invoiceHtml";
import { orderFromLink } from "./words";

const open = (path: string) => redirectSystemPath({ path, initial: true });
it("website links open the app's own page", () => {
  expect(open("https://riderzpro.com/products/all-weather-body-cover")).toBe("/product/all-weather-body-cover");
  expect(open("https://www.riderzpro.com/sellers/indus/grey-cover?x=1")).toBe("/product/grey-cover?seller=indus");
  expect(open("/cart")).toBe("/cart");
  // The same with the app's own scheme, as in a message we send.
  expect(open("riderzpro://products/all-weather-body-cover")).toBe("/product/all-weather-body-cover");
  expect(open("riderzpro://sellers/indus/grey-cover")).toBe("/product/grey-cover?seller=indus");
  expect(open("riderzpro://orders/RZP-ABC234")).toBe("riderzpro://orders/RZP-ABC234");
  // No page for these: home, not an error page.
  for (const u of ["https://riderzpro.com/sellers/indus", "https://riderzpro.com/sellers/indus/", "https://riderzpro.com/products/"]) expect(open(u)).toBe("/");
  expect(open("http://192.168.1.5:8081/x")).toBe("http://192.168.1.5:8081/x");
});
it("a message can only open one of your orders", () => {
  expect(orderFromLink("/orders/RZP-ABC234")).toBe("RZP-ABC234");
  for (const u of ["https://evil.example", "/orders/../account/settings", "/account/settings", 5, undefined]) expect(orderFromLink(u)).toBeNull();
});
it("typed text can't break the invoice page", () => expect(safe('<img src=x onerror="a">')).toBe("&lt;img src=x onerror=&quot;a&quot;&gt;"));
