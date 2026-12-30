/**
 * The input checks (zod schemas) of the shopper's forms, loaded when a form is used: they and zod are
 * 90 KB, which every page would otherwise load. `ready()` when the shopper enters the form, `get()` on
 * submit. The server checks everything again in any case.
 */
function onUse<T>(load: () => Promise<T>) {
  return {
    ready: () => void load().catch(() => {}),
    /** Null when they can't be loaded: the connection is gone, and sending wouldn't work either. */
    get: () => load().catch(() => null),
  };
}

export const accountChecks = onUse(() => import("@/lib/account/schemas"));
export const orderChecks = onUse(() => import("@/components/cart/orderSchema"));
export const warrantyChecks = onUse(() => import("@/lib/warranty/schema"));

export const NO_CONNECTION = "We couldn't reach the site. Check your connection and try again.";
