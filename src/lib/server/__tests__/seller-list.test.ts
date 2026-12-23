import { expect, it, vi } from "vitest";

const HELD = 1_200;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({
  DatabaseNotConfigured: class extends Error {},
  sqlSlow: async () => [],
  sqlOne: async () => null,
  sql: async (text: string) => {
    if (!text.includes("FROM vendor_products p")) return [];
    const limit = Number(/LIMIT (\d+)/.exec(text)![1]);
    return Array.from({ length: Math.min(limit, HELD) }, (_, n) => ({
      id: `p${n}`, vendor_id: "v1", v_id: "v1", v_store_name: "Shop", v_slug: "shop", slug: `cover-${n}`, title: `Car cover ${n}`, brand: "Acme", department: "covers-guards", group_slug: "exterior",
      part_type: "aftermarket", sku: `S${n}`, mrp: 200, price: 100, stock: 3, images: [], fitment: ["universal"], variant: null, summary: null,
    }));
  },
}));

it("lists every live seller product, not only the first 500", async () => {
  const { liveVendorItems } = await import("../marketplace");
  expect(await liveVendorItems()).toHaveLength(HELD);
});
