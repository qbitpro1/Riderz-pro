import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gstinCheckChar } from "@/lib/vendor/validators";

// A made-up company: the real details are only ever in the server's settings.
const COMPANY = { INVOICE_LEGAL_NAME: "Example Traders Private Limited", INVOICE_GSTIN: `29AAAAA0000A1Z${gstinCheckChar("29AAAAA0000A1Z")}`, INVOICE_ADDRESS: "1 Example Road, Bengaluru" };
const set = (over: Partial<typeof COMPANY> = {}) => Object.entries({ ...COMPANY, ...over }).forEach(([k, v]) => vi.stubEnv(k, v));
const load = async () => ({ ...(await import("./supplier")), policies: await import("@/lib/data/policies"), faq: await import("@/lib/data/faq") });
const words = (m: Awaited<ReturnType<typeof load>>) => JSON.stringify([m.policies.SUPPORT_POLICIES, m.policies.LEGAL_POLICIES, m.faq.FAQ_GROUPS]);

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

describe("registered for GST or not", () => {
  it.each([{ INVOICE_LEGAL_NAME: "" }, { INVOICE_GSTIN: "" }, { INVOICE_ADDRESS: " " }, { INVOICE_GSTIN: "29AAAAA0000A1Z0" }])("isn't with %o, and no policy or answer mentions it", async (over) => {
    set(over);
    const m = await load();
    expect(m.gstRegistered()).toBe(false);
    expect(m.invoiceSupplier()).toBeNull();
    expect(m.billFor(null)).toBe("receipt");
    expect(words(m)).not.toMatch(/\bGST(IN)?\b|tax invoice/i);
  });

  it("is with all three, and then says so", async () => {
    set();
    const m = await load();
    expect(m.gstRegistered()).toBe(true);
    expect(m.invoiceSupplier()).toMatchObject({ gstin: COMPANY.INVOICE_GSTIN, state: "Karnataka", stateCode: "29" });
    expect([m.billFor(null), m.billFor(new Date())]).toEqual(["invoice", "receipt"]);
    expect(words(m)).toContain("include GST");
  });

  it("names the company on tax invoices only, unless SHOW_COMPANY_ON_SITE says so", async () => {
    set();
    const quiet = words(await load());
    for (const v of Object.values(COMPANY)) expect(quiet).not.toContain(v);
    vi.resetModules();
    vi.stubEnv("SHOW_COMPANY_ON_SITE", "true");
    const shown = words(await load());
    for (const v of [`${COMPANY.INVOICE_LEGAL_NAME} (GSTIN ${COMPANY.INVOICE_GSTIN})`, COMPANY.INVOICE_ADDRESS]) expect(shown).toContain(v);
  });
});
