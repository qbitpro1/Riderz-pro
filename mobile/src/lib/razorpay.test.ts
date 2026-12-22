import { isTestKey, payOneRupeeTest, readFailure } from "./razorpay";

const mockOpen = jest.fn();
let mockMissing = false;
jest.mock("@/platform/checkout", () => ({ loadCheckout: () => (mockMissing ? null : { open: (o: unknown) => mockOpen(o) }) }));
beforeEach(() => {
  mockOpen.mockReset();
  mockMissing = false;
});

test("live keys and nonsense are refused before anything opens", async () => {
  expect(isTestKey("rzp_test_AbCd12345678")).toBe(true);
  for (const key of ["rzp_live_AbCd12345678", "", "secret"]) await expect(payOneRupeeTest(key, "#F03030")).rejects.toThrow(/test key/);
  expect(mockOpen).not.toHaveBeenCalled();
});

test("asks for exactly one rupee, in paise", async () => {
  mockOpen.mockResolvedValue({ razorpay_payment_id: "pay_1" });
  await expect(payOneRupeeTest(" rzp_test_AbCd12345678 ", "#F03030")).resolves.toEqual({ state: "paid", paymentId: "pay_1" });
  expect(mockOpen).toHaveBeenCalledWith(expect.objectContaining({ key: "rzp_test_AbCd12345678", amount: 100, currency: "INR" }));
});

test("closing the screen is not an error; a bank refusal is", () => {
  expect(readFailure({ code: 0, description: "Payment cancelled by user" })).toEqual({ state: "cancelled" });
  expect(readFailure({ code: 1, error: { reason: "payment_cancelled" } })).toEqual({ state: "cancelled" });
  expect(readFailure({ code: 1, error: { reason: "payment_failed", description: "Bank declined" } })).toEqual({ state: "failed", message: "Bank declined" });
  expect(readFailure(undefined)).toEqual({ state: "failed", message: "The payment didn't go through." });
});

test("a build without the payment screen says so, and doesn't call it a failed payment", async () => {
  mockMissing = true;
  await expect(payOneRupeeTest("rzp_test_AbCd12345678", "#F03030")).resolves.toEqual({ state: "unavailable" });
});
