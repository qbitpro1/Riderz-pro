import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import PHOTOS from "@/lib/data/product-photos.json";

vi.mock("server-only", () => ({}));

describe("checked product photos", () => {
  it("belong to products that exist, and every file is there", async () => {
    const { fileProducts } = await import("./file-source");
    const all = new Map(fileProducts().map((p) => [p.detail.slug, p]));
    for (const [slug, photos] of Object.entries(PHOTOS)) {
      const p = all.get(slug);
      expect(p, slug).toBeDefined();
      expect(p!.detail.images.map((i) => (i.kind === "remote" ? i.src : i.key))).toEqual(photos.map((x) => x.src));
      if (p!.item && !photos.length) expect(p!.item.image).toEqual({ kind: "none" });
      for (const x of photos) expect(existsSync(`public${x.src}`), x.src).toBe(true);
    }
  });
});
