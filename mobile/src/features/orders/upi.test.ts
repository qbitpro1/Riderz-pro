import { orderWord } from "./words";
import { referenceProblem } from "./upi";

test("the transaction ID may be left out, and must look like one when it isn't", () => {
  expect(referenceProblem("")).toBeNull();
  expect(referenceProblem("4123 5678 9012")).toBeNull();
  expect(referenceProblem("12")).not.toBeNull();
  expect(referenceProblem("4123567890!!")).not.toBeNull();
});

test("the list says first what the customer has to do", () => {
  expect(orderWord({ status: "placed", upi: "waiting" }).text).toBe("Payment needed");
  expect(orderWord({ status: "placed", upi: "submitted" }).text).toBe("Checking payment");
  expect(orderWord({ status: "cancelled", upi: "waiting" }).text).toBe("Cancelled");
  expect(orderWord({ status: "placed" }).text).toBe("Placed");
});
