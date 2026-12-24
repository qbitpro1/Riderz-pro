import { describe, expect, it } from "vitest";
import { installMode, offeredInstallation } from "./install";

const d = { department: "multimedia", group: "speakers", title: "Speaker", installation: null } as const;

describe("installMode", () => {
  it("is what the seller chose", () => {
    for (const m of ["offered", "self", "none"] as const) expect(installMode({ ...d, installMode: m })).toBe(m);
  });
  it("follows the product's record until then", () => {
    expect(installMode({ ...d, installation: { price: 1500, time: null } })).toBe("offered");
    expect(installMode({ ...d, installation: { price: 0, time: "2 hours" } })).toBe("offered");
    expect(installMode(d)).toBe("self");
    expect(installMode({ ...d, department: "covers-guards", group: "exterior", title: "Riderzpro Car Body Cover" })).toBe("none");
  });
  it("is not offered without a price: the makers' price lists only say that it is possible", () => {
    const listed = { ...d, installation: { price: null, time: null } };
    expect(installMode(listed)).toBe("self");
    expect(offeredInstallation(listed)).toBeNull();
    expect(offeredInstallation({ installation: { price: 0, time: null } })).toEqual({ price: 0, time: null });
  });
});
