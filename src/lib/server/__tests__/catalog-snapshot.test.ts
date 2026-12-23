import { beforeEach, describe, expect, it, vi } from "vitest";

/** How often the shop asks the database whether the catalogue changed (src/lib/server/catalog.ts). */
const db = vi.hoisted(() => ({ version: "1", versionChecks: 0, loads: 0, price: 100, wait: null as Promise<void> | null }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({
  DatabaseNotConfigured: class extends Error {},
  sqlSlow: async () => [],
  sqlOne: async () => null,
  sql: async (text: string) => {
    if (text.includes("max(updated_at)")) {
      db.versionChecks++;
      const v = db.version;
      await (db.wait ?? new Promise((r) => setTimeout(r, 5)));
      return [{ v }];
    }
    if (text.includes("SELECT slug, item_id")) {
      db.loads++;
      return [{ slug: "mat", item_id: null, brand: "riderzpro", status: "live", item: null, price: db.price, mrp: null, stock: null, sort: 1, sale: "on", detail: { slug: "mat", title: "Mat", images: [], options: [], specs: [], fitment: [], availability: "in-stock", indexable: true, department: "interior", group: "mats", groupName: "Mats", brandName: "Riderzpro" } }];
    }
    return [];
  },
}));
vi.mock("@/lib/store/file-source", () => ({ fileProducts: () => [] }));

import { catalogSnapshot, getCatalog, invalidateCatalog } from "../catalog";

const price = async () => (await getCatalog())[0]!.price;

beforeEach(() => {
  vi.useRealTimers();
  invalidateCatalog();
  Object.assign(db, { version: "1", versionChecks: 0, loads: 0, price: 100, wait: null });
});

describe("catalogue snapshot", () => {
  it("asks once for everyone who comes at the same moment, and reads the products once", async () => {
    const all = await Promise.all(Array.from({ length: 50 }, () => catalogSnapshot()));
    expect(new Set(all).size).toBe(1);
    expect([db.versionChecks, db.loads]).toEqual([1, 1]);
    await catalogSnapshot();
    expect(db.versionChecks).toBe(1);
  });

  it("notices a change made by another process after a second", async () => {
    expect(await price()).toBe(100);
    Object.assign(db, { version: "2", price: 90 });
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1_001);
    expect(await price()).toBe(90);
    vi.restoreAllMocks();
  });

  it("shows this process's own change at once, even when a check was under way", async () => {
    let answer = () => {};
    db.wait = new Promise((r) => (answer = r));
    const early = getCatalog();
    Object.assign(db, { version: "2", price: 90, wait: null });
    invalidateCatalog();
    answer();
    expect((await early)[0]!.price).toBe(90);
    expect(await price()).toBe(90);
  });

  it("tries again after the database was away", async () => {
    db.wait = Promise.reject(new Error("away"));
    await expect(catalogSnapshot()).rejects.toThrow("away");
    db.wait = null;
    expect(await price()).toBe(100);
  });
});
