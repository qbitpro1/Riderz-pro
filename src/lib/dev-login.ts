/**
 * DEVELOPMENT LOGIN (owner, 17 Dec 2026)
 *
 * One email and password that sign in to every panel of a LOCAL development site:
 *   customer account   /account/sign-in   email DEV_LOGIN_EMAIL, sign-in code DEV_LOGIN_PASSWORD
 *   seller portal      /vendor/auth        opens the Indus Enterprises demo store (or the first approved store);
 *                                          the same password also unlocks its Offline Store screen
 *   admin              /admin/sign-in      signs in as an owner ("Developer")
 *
 * It never works in production (`next start` / `npm start` always run with NODE_ENV=production), so it
 * cannot open the live site. Client-safe: the sign-in pages show it as a hint in development.
 */
export const DEV_LOGIN_EMAIL = "dev@riderzpro.com";
export const DEV_LOGIN_PASSWORD = "123456";

export const devLoginOn = (): boolean => process.env.NODE_ENV !== "production";

/** True only in development, for the development email (any case) and password. */
export function isDevLogin(email: string, password: string): boolean {
  return devLoginOn() && email.trim().toLowerCase() === DEV_LOGIN_EMAIL && password === DEV_LOGIN_PASSWORD;
}

/** True only in development, for the development password (unlocking a store screen). */
export const isDevPassword = (password: string): boolean => devLoginOn() && password === DEV_LOGIN_PASSWORD;
