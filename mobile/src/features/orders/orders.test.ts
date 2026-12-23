import type { OrderPart } from "@contract";
import { fit, project, tilesFor } from "./tiles";
import { day, progress } from "./words";

const part = (status: string | null) => ({ status }) as OrderPart;
const order = (status: "placed" | "confirmed" | "completed" | "cancelled") => ({ status, payment: null });

describe("progress", () => {
  it("follows the seller for a seller's part, and the order for Riderzpro's", () => {
    expect(progress(part("packed"), order("confirmed"))).toMatchObject({ done: 3, ended: null });
    expect(progress(part(null), order("confirmed"))).toMatchObject({ done: 2, steps: ["Placed", "Confirmed", "Delivered"] });
  });
  it("says how it ended when it ended otherwise, and survives a status it doesn't know", () => {
    expect(progress(part("returned"), order("completed")).ended).toBe("Returned");
    // Riderzpro's own parcel is never "packed".
    expect(progress({ ...part("shipped"), key: "house" }, order("confirmed"))).toMatchObject({ done: 3, steps: ["Placed", "Confirmed", "Shipped", "Delivered"] });
    expect(progress({ ...part("accepted"), key: "house" }, order("confirmed")).done).toBe(2);
    expect(progress(part(null), order("cancelled")).ended).toBe("Cancelled");
    expect(progress(part("teleported"), order("placed"))).toMatchObject({ done: 1, ended: null });
  });
});

describe("map", () => {
  const rider = { lat: 28.6139, lng: 77.209 };
  const home = { lat: 28.5355, lng: 77.391 };
  it("puts the middle of the world in the middle of the map", () => {
    expect(project({ lat: 0, lng: 0 }, 1)).toEqual({ x: 256, y: 256 });
  });
  it("fits both points inside the view, as close as it can", () => {
    const v = fit([rider, home], 360, 230);
    for (const p of [rider, home]) {
      const q = project(p, v.zoom);
      expect(q.x - v.left).toBeGreaterThan(40);
      expect(q.x - v.left).toBeLessThan(320);
      expect(q.y - v.top).toBeGreaterThan(40);
      expect(q.y - v.top).toBeLessThan(190);
    }
    expect(v.zoom).toBeGreaterThan(8);
  });
  it("covers the whole view with squares", () => {
    const v = fit([rider], 360, 230);
    const t = tilesFor(v, 360, 230);
    expect(Math.min(...t.map((x) => x.x))).toBeLessThanOrEqual(0);
    expect(Math.max(...t.map((x) => x.x)) + 256).toBeGreaterThanOrEqual(360);
    expect(t.length).toBeLessThanOrEqual(6);
  });
});

it("writes dates the way the website does", () => expect(day("2026-12-22T10:00:00.000Z")).toBe("22 Dec 2026"));
