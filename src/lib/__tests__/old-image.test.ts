import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";
import { currentImageUrl } from "../old-image";
import { APP_IMAGE_WIDTHS } from "../server/app/image";

const ask = (url: string, w: number, q: number) => currentImageUrl(new URLSearchParams({ url, w: String(w), q: String(q) }));
const images = nextConfig.images!;
const widths = [...images.deviceSizes!, ...images.imageSizes!];

describe("photo sizes", () => {
  it("still makes every size installed apps ask for", () => {
    for (const w of APP_IMAGE_WIDTHS) expect(widths).toContain(w);
    // The list built into the app versions that people have installed (mobile/src/api/client.ts).
    for (const w of [128, 256, 420, 640, 828, 1200]) expect(widths).toContain(w);
    expect(images.qualities).toContain(75);
  });

  it("answers every size and quality the website used before with one it makes now", () => {
    for (const w of [360, 420, 640, 750, 828, 1080, 1200, 1600, 1920, 64, 96, 128, 200, 256, 320, 420]) {
      for (const q of [60, 68, 72, 75]) {
        const to = ask("/api/files/fil_1234567890", w, q);
        const now = to ? new URL(to, "http://x").searchParams : new URLSearchParams({ w: String(w), q: String(q) });
        expect(widths).toContain(Number(now.get("w")));
        expect(Number(now.get("w"))).toBeGreaterThanOrEqual(Math.min(w, 1600));
        expect(images.qualities).toContain(Number(now.get("q")));
      }
    }
  });

  it("finds our own copy of a stock photo that came from Unsplash, with or without its crop", () => {
    const to = ask("https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1200&q=80", 640, 75);
    expect(new URL(to!, "http://x").searchParams.get("url")).toBe("/media/suvDesertRocks.webp");
    expect(ask("https://images.unsplash.com/photo-unknown", 640, 75)).toBeNull();
  });

  it("leaves today's requests alone", () => {
    expect(ask("/media/suvDesertRocks.webp", 640, 75)).toBeNull();
  });
});
