import { api, ApiFailure, photo } from "./client";
import { listPath } from "./queries";

const answer = (status: number, body: unknown) => jest.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body });
const failure = async (p: Promise<unknown>) => p.then(() => { throw new Error("should have failed"); }, (e: ApiFailure) => e);

describe("api", () => {
  it("names the app and gives the answer", async () => {
    const f = (globalThis.fetch = answer(200, { ok: true, x: 1 }));
    await expect(api("/config")).resolves.toEqual({ ok: true, x: 1 });
    expect(f.mock.calls[0][1].headers["X-Riderzpro-App"]).toMatch(/^(ios|android)\/\d+\.\d+\.\d+$/);
  });
  it("tells no connection, maintenance, a refusal and a fault apart", async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new TypeError("Network request failed"));
    expect((await failure(api("/x"))).kind).toBe("offline");
    globalThis.fetch = answer(503, { ok: false, error: "maintenance", message: "Down" });
    expect((await failure(api("/x"))).kind).toBe("maintenance");
    globalThis.fetch = answer(404, { ok: false, error: "not_found", message: "This product is no longer available." });
    expect(await failure(api("/x"))).toMatchObject({ kind: "refused", message: "This product is no longer available.", code: "not_found" });
    globalThis.fetch = answer(500, null);
    expect((await failure(api("/x"))).kind).toBe("broken");
  });
  it("calls an answer that stops halfway a slow connection, not a fault of ours", async () => {
    jest.useFakeTimers();
    globalThis.fetch = jest.fn(async (_url, init) => ({ ok: true, status: 200, json: () => new Promise((_, no) => init!.signal!.addEventListener("abort", () => no(new Error("Aborted")))) })) as unknown as typeof fetch;
    const asked = failure(api("/x"));
    await jest.advanceTimersByTimeAsync(16_000);
    jest.useRealTimers();
    expect((await asked).kind).toBe("offline");
  });
});

describe("photo", () => {
  const image = { url: "/_next/image?url=a&w={w}&q=75", alt: "", fit: "contain", tone: "light" } as const;
  const width = (points: number, density: number) => /w=(\d+)/.exec(photo(image, points, density))![1];
  it("asks for the smallest size that is sharp enough", () => {
    expect(width(52, 3)).toBe("128");
    expect(width(180, 2)).toBe("420");
    expect(width(390, 3)).toBe("1200");
    expect(width(2000, 3)).toBe("1200");
  });
});

describe("listPath", () => {
  it("writes only the filters that are on", () => {
    expect(listPath({}, null)).toBe("/products");
    expect(listPath({ q: " car cover ", brand: ["recoil", "autoform"], fits: undefined, car: "thar" }, "24")).toBe("/products?q=car%20cover&brand=recoil%2Cautoform&car=thar&cursor=24");
  });
});
