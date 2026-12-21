import { describe, expect, it } from "vitest";
import { unzip, ZipError } from "./unzip";

// Made with the zip command: SC-01/1.jpg ("hello-photo-1"), big.png (5000 zero bytes, deflated), notes.txt.
const DEFLATED = "UEsDBAoAAAAAACNolV0AAAAAAAAAAAAAAAAGAAAAU0MtMDEvUEsDBAoAAAAAACNolV3Z0UZeDQAAAA0AAAALAAAAU0MtMDEvMS5qcGdoZWxsby1waG90by0xUEsDBBQAAAAIACNolV2oDuXYFgAAAIgTAAAHAAAAYmlnLnBuZ+3BMQEAAADCoPVPbQo/oAAAAACAtwFQSwMECgAAAAAAI2iVXYMW3IwBAAAAAQAAAAkAAABub3Rlcy50eHR4UEsBAh4DCgAAAAAAI2iVXQAAAAAAAAAAAAAAAAYAAAAAAAAAAAAQAO1BAAAAAFNDLTAxL1BLAQIeAwoAAAAAACNolV3Z0UZeDQAAAA0AAAALAAAAAAAAAAEAAACkgSQAAABTQy0wMS8xLmpwZ1BLAQIeAxQAAAAIACNolV2oDuXYFgAAAIgTAAAHAAAAAAAAAAAAAACkgVoAAABiaWcucG5nUEsBAh4DCgAAAAAAI2iVXYMW3IwBAAAAAQAAAAkAAAAAAAAAAQAAAKSBlQAAAG5vdGVzLnR4dFBLBQYAAAAABAAEANkAAAC9AAAAAAA=";
// The same 1.jpg, stored without compression (zip -0).
const STORED = "UEsDBAoAAAAAACNolV3Z0UZeDQAAAA0AAAALABwAU0MtMDEvMS5qcGdVVAkAA7rVKGu61ShrdXgLAAEE9QEAAAQAAAAAaGVsbG8tcGhvdG8tMVBLAQIeAwoAAAAAACNolV3Z0UZeDQAAAA0AAAALABgAAAAAAAAAAACkgQAAAABTQy0wMS8xLmpwZ1VUBQADutUoa3V4CwABBPUBAAAEAAAAAFBLBQYAAAAAAQABAFEAAABSAAAAAAA=";
const blob = (b64: string) => new Blob([Buffer.from(b64, "base64")]);
const isPhoto = (p: string) => /\.(jpe?g|png|webp)$/i.test(p);

describe("unzip", () => {
  it("reads deflated photos with their folder paths and skips other files", async () => {
    const got = await unzip(blob(DEFLATED), isPhoto);
    expect(got.map((e) => e.path).sort()).toEqual(["SC-01/1.jpg", "big.png"]);
    const jpg = got.find((e) => e.path === "SC-01/1.jpg")!;
    expect(await jpg.data.text()).toBe("hello-photo-1");
    const png = got.find((e) => e.path === "big.png")!;
    expect(png.data.size).toBe(5000);
  });

  it("reads stored entries", async () => {
    const got = await unzip(blob(STORED));
    expect(got).toHaveLength(1);
    expect(await got[0].data.text()).toBe("hello-photo-1");
  });

  it("says plainly when the file is not a zip", async () => {
    await expect(unzip(new Blob(["not a zip at all"]))).rejects.toBeInstanceOf(ZipError);
  });
});
