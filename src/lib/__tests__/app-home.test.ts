import { describe, expect, it } from "vitest";
import { APP_HOME_SECTIONS, readAppHome } from "../app-home";

const all = APP_HOME_SECTIONS.map((s) => s.id);

describe("readAppHome", () => {
  it("shows every section in the usual order when nothing is saved", () => {
    expect(readAppHome(undefined)).toEqual({ sections: all.map((id) => ({ id, on: true })), notice: null });
  });
  it("keeps the saved order and puts sections it doesn't name at the end, shown", () => {
    const { sections } = readAppHome({ sections: [{ id: "offers", on: true }, { id: "banners", on: false }] });
    expect(sections.slice(0, 2)).toEqual([{ id: "offers", on: true }, { id: "banners", on: false }]);
    expect(sections.map((s) => s.id).sort()).toEqual([...all].sort());
    expect(sections.slice(2).every((s) => s.on)).toBe(true);
  });
  it("ignores unknown, repeated and broken entries", () => {
    const { sections, notice } = readAppHome({ sections: [{ id: "gone" }, null, { id: "ready", on: true }, { id: "ready", on: false }], notice: "   " });
    expect(sections).toHaveLength(all.length);
    expect(sections[0]).toEqual({ id: "ready", on: true });
    expect(notice).toBeNull();
  });
});
