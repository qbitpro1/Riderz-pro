import { describe, expect, it } from "vitest";
import { installMode } from "./install";

const d = { department: "multimedia", group: "speakers", title: "Speaker", installation: null } as const;

describe("installMode", () => {
  it("is what the seller chose", () => {
    for (const m of ["offered", "self", "none"] as const) expect(installMode({ ...d, installMode: m })).toBe(m);
  });
  it("follows the product's record until then", () => {
    expect(installMode({ ...d, installation: { price: null, time: null } })).toBe("offered");
    expect(installMode(d)).toBe("self");
    expect(installMode({ ...d, department: "covers-guards", group: "exterior", title: "Riderzpro Car Body Cover" })).toBe("none");
  });
});
