import { api } from "@/api/client";
import { count, noteCrash, nowOn, sendCounts, sendCrash } from "./report";
import { isTooOld } from "./version";

const mockFiles = new Map<string, string>();
jest.mock("@/lib/storage", () => ({ readSaved: (n: string) => mockFiles.get(n) ?? null, save: (n: string, t: string) => void mockFiles.set(n, t) }));
jest.mock("@/platform/vault", () => ({ readSecret: () => null, keepSecret: () => {} }));
jest.mock("@/api/client", () => ({ api: jest.fn() }));
const call = api as jest.Mock;
beforeEach(() => call.mockReset().mockResolvedValue({}));

it("a crash waits on the phone until the server has it, and goes once", async () => {
  nowOn("/orders/[number]");
  noteCrash(new TypeError("boom"));
  call.mockRejectedValueOnce(new Error("offline"));
  await sendCrash();
  await sendCrash();
  await sendCrash();
  expect(call).toHaveBeenCalledTimes(2);
  expect(call.mock.calls[1][1].body).toMatchObject({ message: "TypeError: boom", screen: "/orders/[number]" });
});

it("counts are sent together, and only counts", async () => {
  count("add");
  count("add");
  count("open");
  await sendCounts();
  await sendCounts();
  expect(call.mock.calls).toEqual([["/health/usage", { method: "POST", body: { counts: { add: 2, open: 1 } } }]]);
});

it("knows which version is older", () => {
  expect([isTooOld("1.9.0", "1.10.0"), isTooOld("1.10.0", "1.9.9"), isTooOld("1.2.0", "1.2.0"), isTooOld("0.1.0", "0.0.0")]).toEqual([true, false, false, false]);
});
