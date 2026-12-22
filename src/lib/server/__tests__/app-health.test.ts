import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { scrub, crashSchema } = await import("../app/health");

describe("crash reports", () => {
  it("lose anything that looks like a person", () => {
    expect(scrub("No user asha.rao@example.com with 98765 43210 or +91-9876543210")).toBe("No user [email] with [number] or [number]");
    expect(scrub("Authorization: Bearer qxfRqPs7Uu992TguzvMBOD1pYadYvAhyqwCteG743cM")).toBe("Authorization: [token]");
  });
  it("keep what helps to find the fault, and stay short", () => {
    expect(scrub("undefined is not a function at Cart (index.bundle:1201:33)")).toBe("undefined is not a function at Cart (index.bundle:1201:33)");
    expect(crashSchema.parse({ message: "word ".repeat(100) }).message).toHaveLength(300);
  });
});
