import { afterEach, describe, expect, it, vi } from "vitest";
import { DEV_LOGIN_EMAIL, DEV_LOGIN_PASSWORD, isDevLogin, isDevPassword } from "../dev-login";

afterEach(() => vi.unstubAllEnvs());

describe("development login", () => {
  it("works in development, for the dev email (any case) and password only", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(isDevLogin(DEV_LOGIN_EMAIL, DEV_LOGIN_PASSWORD)).toBe(true);
    expect(isDevLogin(" DEV@Riderzpro.com ", DEV_LOGIN_PASSWORD)).toBe(true);
    expect(isDevLogin(DEV_LOGIN_EMAIL, "1234567")).toBe(false);
    expect(isDevLogin("someone@riderzpro.com", DEV_LOGIN_PASSWORD)).toBe(false);
    expect(isDevPassword(DEV_LOGIN_PASSWORD)).toBe(true);
  });

  it("never works in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(isDevLogin(DEV_LOGIN_EMAIL, DEV_LOGIN_PASSWORD)).toBe(false);
    expect(isDevPassword(DEV_LOGIN_PASSWORD)).toBe(false);
  });
});
