"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useLatest } from "@/lib/client/hooks";
import Link from "next/link";
import { api, ApiFailure } from "@/lib/vendor/client";
import { INDIAN_STATES } from "@/lib/vendor/formats";
import { installsIn, noInstallIn } from "@/lib/store/install";
import { NO_CONNECTION, orderChecks } from "@/lib/client/checks";
import type { CartLine } from "@/lib/store/types";
import { Icon } from "@/components/ui/Icon";
import { useCart } from "./CartContext";
import { useAccount } from "@/components/account/AccountContext";
import { ADDRESS_MAX, type AddressView } from "@/lib/account/types";
import { rupees } from "@/lib/format";
import { openCheckout, type RazorpaySuccess } from "@/lib/payments/checkout";
import { holdMinutes } from "@/lib/payments/types";
import { forgetAttempt, keepForUpi, sendOrder } from "./attempt";
import type { CustomerDetails } from "./orderSchema";
import { DetectLocation, type DetectedLocation } from "@/components/location/DetectLocation";
import type { LatLng } from "@/lib/tracking/geo";

/**
 * payment: "paid"       paid online and confirmed
 *          "confirming" Razorpay reported success but our confirmation didn't answer (the webhook will settle it)
 *          "refund_due" the money arrived after the order had expired; it will be refunded
 *          "cod"        cash on delivery: placed, paid at the door
 *          "upi"        placed; its own page shows our UPI code and takes the screenshot
 */
export type PlacedOrder = {
  number: string;
  total: number;
  payment: "paid" | "confirming" | "refund_due" | "cod" | "upi";
};

type PayPhase = "idle" | "creating" | "open" | "verifying" | "dismissed";
const DEV = process.env.NODE_ENV !== "production";

type Totals = { subtotal: number; installTotal: number; shipping: number; total: number; discount?: number; couponCode?: string };
type Values = {
  name: string;
  mobile: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  notes: string;
};
const DRAFT_KEY = "riderzpro.checkout-draft";
const EMPTY: Values = { name: "", mobile: "", email: "", address: "", city: "", state: "", pincode: "", notes: "" };

/**
 * Delivery details, then POST /api/orders. UPI (our own QR code, on the order's page), online payment, or cash
 * on delivery: whichever are on.
 *
 * The server prices the order and creates a Razorpay order; Razorpay Checkout
 * (loaded only now) takes the payment; /api/payments/razorpay/verify confirms it; then the cart
 * is cleared. A closed payment window keeps the order (and its stock) for a while, so paying again
 * reuses it, also after the page is opened again; choosing another way to pay gives it up (attempt.ts). Without Razorpay keys the pay button stays off and says why.
 */
export function CheckoutForm({
  lines,
  totals,
  onPlaced,
  unavailable = 0,
  onPriceChanged,
}: {
  lines: CartLine[];
  totals: Totals;
  onPlaced: (order: PlacedOrder) => void;
  /** Lines the cart marked as not orderable right now (CartAvailability); paying waits until they are fixed. */
  unavailable?: number;
  /** The server's total differed from the page's: fetch today's prices again. */
  onPriceChanged?: () => void;
}) {
  const { clear, reprice } = useCart();
  const { customer, ready: accountReady } = useAccount();
  const uid = useId();
  const [values, setValues] = useState<Values>(EMPTY);
  const [saved, setSaved] = useState<AddressView[]>([]);
  const [chosen, setChosen] = useState<string | "new">("new");
  const [saveNew, setSaveNew] = useState(true);
  /** Set once the shopper types an address, so saved addresses arriving late never overwrite it. */
  const typedAddress = useRef(false);
  /** GPS point from "Detect my location"; dropped when the city, state or pincode is changed by hand. */
  const [point, setPoint] = useState<LatLng | null>(null);

  function pick(a: AddressView | "new") {
    setPoint(null);
    if (a === "new") {
      setChosen("new");
      setValues((v) => ({ ...v, address: "", city: "", state: "", pincode: "" }));
      return;
    }
    setChosen(a.id);
    setValues((v) => ({ ...v, name: a.name, mobile: a.mobile, address: a.address, city: a.city, state: a.state, pincode: a.pincode }));
    setErrors({});
  }

  // Details typed before going to sign in come back with the shopper (this browser tab only).
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      sessionStorage.removeItem(DRAFT_KEY);
      const d = JSON.parse(raw) as Partial<Values>;
      const typed = Object.fromEntries((Object.keys(EMPTY) as (keyof Values)[]).filter((k) => typeof d[k] === "string" && d[k]).map((k) => [k, d[k]]));
      if (typed.address) typedAddress.current = true;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring from browser storage, once
      setValues((v) => ({ ...v, ...typed }));
    } catch {
      /* storage blocked or unreadable: start empty */
    }
  }, []);
  const keepDraft = () => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(values));
    } catch {
      /* storage blocked: they type it again */
    }
  };

  // Signed in: fill in the account's details once per account (never over what was typed)…
  const customerId = customer?.id ?? null;
  const [filledFor, setFilledFor] = useState<string | null>(null);
  if (customer && filledFor !== customer.id) {
    setFilledFor(customer.id);
    setValues((v) => ({
      ...v,
      name: v.name || customer.name || "",
      mobile: v.mobile || customer.mobile || "",
      email: v.email || customer.email || "",
    }));
  }

  // …and offer its saved addresses, picking the default unless the shopper already chose or typed one.
  const chosenRef = useLatest(chosen);
  useEffect(() => {
    if (!customerId) return;
    let alive = true;
    api<{ addresses: AddressView[] }>("/api/account/addresses")
      .then(({ addresses }) => {
        if (!alive || addresses.length === 0) return;
        setSaved(addresses);
        if (typedAddress.current || chosenRef.current !== "new") return;
        const a = addresses.find((x) => x.isDefault) ?? addresses[0];
        setPoint(null);
        setChosen(a.id);
        setValues((v) => ({ ...v, name: a.name, mobile: a.mobile, address: a.address, city: a.city, state: a.state, pincode: a.pincode }));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [customerId, chosenRef]);

  function detected(loc: DetectedLocation) {
    typedAddress.current = true;
    if (chosen !== "new") setChosen("new");
    setPoint({ lat: loc.lat, lng: loc.lng });
    const a = loc.address;
    if (!a) return;
    const state = (INDIAN_STATES as readonly string[]).find((s) => s.toLowerCase() === a.state.trim().toLowerCase()) ?? "";
    setValues((v) => ({
      ...v,
      address: [a.line, a.area].filter(Boolean).join(", ").slice(0, 240) || v.address,
      city: a.city || v.city,
      state: state || v.state,
      pincode: /^\d{6}$/.test(a.pincode) ? a.pincode : v.pincode,
    }));
  }

  /** After the order is placed: keep a new address in the account (best effort, never blocks the order). */
  function rememberAddress(c: { name: string; mobile: string; address: string; city: string; state: string; pincode: string }) {
    if (!customer || chosen !== "new" || !saveNew || saved.length >= ADDRESS_MAX) return;
    const label = saved.length === 0 ? "Home" : `Address ${saved.length + 1}`;
    api("/api/account/addresses", { body: { label, ...c, isDefault: saved.length === 0 } }).catch(() => {});
  }
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  /* ---- payment ---- */
  const [onlineEnabled, setOnlineEnabled] = useState<boolean | null>(null);
  const [cod, setCod] = useState<{ enabled: boolean; max: number }>({ enabled: false, max: 0 });
  const [upiOn, setUpiOn] = useState(false);
  const [method, setMethod] = useState<"online" | "cod" | "upi" | null>(null);
  const [phase, setPhase] = useState<PayPhase>("idle");
  /** The order placed for an online payment that isn't made yet. It holds its pieces for a while. */
  const [held, setHeld] = useState<{ number: string; total: number } | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<{ enabled: boolean; upi?: boolean; cod?: boolean; codMax?: number }>("/api/payments/razorpay/config")
      .then(({ enabled, upi, cod: codOn, codMax }) => {
        if (!alive) return;
        setOnlineEnabled(enabled);
        setUpiOn(Boolean(upi));
        setCod({ enabled: Boolean(codOn), max: codMax ?? 0 });
        setMethod((m) => m ?? (enabled ? "online" : upi ? "upi" : codOn ? "cod" : null));
      })
      .catch(() => alive && setOnlineEnabled(false));
    return () => {
      alive = false;
    };
  }, []);

  /** A refusal, in the server's words, beside the fields it is about. No answer: the same press can be sent again. */
  function refused(err: unknown) {
    setPhase(held ? "dismissed" : "idle");
    if (!(err instanceof ApiFailure) || err.status >= 500) {
      if (err instanceof ApiFailure && err.code === "payments_unavailable") {
        setOnlineEnabled(false);
        setFormError(err.message);
      } else {
        setFormError(err instanceof ApiFailure && err.code === "payment_start_failed" ? err.message : "We couldn't reach Riderzpro just now. Press again: it's still one order, never two.");
      }
      return;
    }
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(err.fields)) next[k.replace(/^customer\./, "")] = v;
    setErrors(next);
    setFormError(err.message);
    if (err.code === "order_expired") setHeld(null);
    if (err.code === "price_changed") onPriceChanged?.();
  }

  function finish(order: PlacedOrder, details: CustomerDetails, earlier = false) {
    // Not paid yet: the cart stays until the screenshot is sent. An earlier order isn't made from this cart.
    if (order.payment === "upi") {
      if (earlier) forgetAttempt();
      else keepForUpi({ number: order.number, total: order.total, lines: lines.map((l) => ({ id: l.id, qty: l.qty })) });
    } else {
      forgetAttempt();
      clear();
    }
    rememberAddress(details);
    setHeld(null);
    setPhase("idle");
    onPlaced(order);
  }

  async function placeOrder(paymentMethod: "online" | "cod" | "upi", details: CustomerDetails) {
    const cartLines = lines.map((l) => ({ id: l.id, qty: l.qty, install: Boolean(l.install) }));
    setPayError(null);
    setPhase("creating");
    let r: Awaited<ReturnType<typeof sendOrder>>;
    try {
      r = await sendOrder({ customer: values, lines: cartLines, paymentMethod, deliveryPoint: point ?? undefined, couponCode: totals.couponCode, expectedTotal: totals.total });
    } catch (err) {
      return refused(err);
    }
    const { number, total } = r.order;
    // Nothing left to pay here: cash on delivery, or the payment had gone through after all.
    if (!r.payment) return finish({ number, total, payment: r.paid ? "paid" : r.upi ? "upi" : "cod" }, details, r.earlier);

    const current = { number, total };
    setHeld(current);
    setPhase("open");
    try {
      await openCheckout({
        ...r.payment,
        orderNumber: number,
        prefill: { name: details.name, email: details.email, mobile: details.mobile },
        onSuccess: (res) => void confirmPayment(current, res, details),
        onFailure: (message) => setPayError(`${message} You can try again in the payment window.`),
        onDismiss: () => setPhase("dismissed"),
      });
    } catch {
      setPhase("dismissed");
      setPayError("The payment window couldn't load. Check your connection and try again.");
    }
  }

  async function confirmPayment(p: { number: string; total: number }, res: RazorpaySuccess, details: CustomerDetails) {
    setPhase("verifying");
    setPayError(null);
    let outcome: PlacedOrder["payment"] = "paid";
    let total = p.total;
    try {
      const v = await api<{ order: { number: string; total: number; paidAfterCancel: boolean } }>("/api/payments/razorpay/verify", { body: res });
      total = v.order.total;
      if (v.order.paidAfterCancel) outcome = "refund_due";
    } catch (err) {
      // The money moved on Razorpay's side; a bad signature is the only answer that means it didn't count.
      if (err instanceof ApiFailure && (err.code === "bad_signature" || err.code === "payment_mismatch")) {
        setPhase("dismissed");
        setPayError(err.message);
        return;
      }
      outcome = "confirming";
    }
    finish({ number: p.number, total, payment: outcome }, details);
  }

  const ADDRESS_FIELDS: (keyof Values)[] = ["address", "city", "state", "pincode"];
  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    if (ADDRESS_FIELDS.includes(k)) {
      typedAddress.current = true;
      // Editing a picked saved address makes it a new one (offered for saving), not a silent edit.
      if (chosen !== "new") setChosen("new");
      if (k !== "address") setPoint(null);
    }
    setValues((v) => ({ ...v, [k]: e.target.value }));
  };

  const codTooBig = cod.max > 0 && totals.total > cod.max;
  // A COD choice whose cart has grown past the limit falls back to online payment.
  // Cash on delivery needs a signed-in account (the server checks this too).
  const codBlocked = codTooBig || !customer;
  /** A guest where every way to pay needs an account: signing in comes first. */
  const mustSignIn = accountReady && !customer && onlineEnabled === false && (cod.enabled || upiOn);
  const upiReady = upiOn && Boolean(customer);
  const wanted = method === "cod" && codBlocked ? (onlineEnabled ? "online" : "upi") : method;
  const payWith = wanted === "upi" && !upiReady ? null : wanted;

  const payBusy = phase === "creating" || phase === "open" || phase === "verifying";
  // An order waiting for its payment holds its own pieces; the cart check knows (attempt.ts) and doesn't mark them.
  /** Installation chosen, for a city where Riderzpro doesn't install yet. */
  const noInstall = Boolean(values.state && values.city.trim()) && !installsIn(values.state, values.city) && lines.some((l) => l.install);
  const blocked = unavailable > 0 || noInstall;

  const checking = useRef(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (payBusy || blocked) return;
    setFormError(null);

    // The checks may still be on their way: a second press meanwhile does nothing.
    if (checking.current) return;
    checking.current = true;
    const checks = await orderChecks.get();
    checking.current = false;
    if (!checks) return setFormError(NO_CONNECTION);
    const parsed = checks.customerSchema.safeParse(values);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      setFormError("Please fix the highlighted details.");
      const first = Object.keys(next)[0];
      if (first) document.getElementById(`${uid}-${first}`)?.focus();
      return;
    }
    setErrors({});
    if (payWith) await placeOrder(payWith, parsed.data);
  }

  const field = (k: keyof Values, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className="label" htmlFor={`${uid}-${k}`}>
        {label}
      </label>
      <input
        id={`${uid}-${k}`}
        className="field"
        value={values[k]}
        onChange={set(k)}
        aria-invalid={Boolean(errors[k])}
        aria-describedby={errors[k] ? `${uid}-${k}-err` : undefined}
        {...props}
      />
      {errors[k] && (
        <p id={`${uid}-${k}-err`} className="mt-1 text-xs text-danger">
          {errors[k]}
        </p>
      )}
    </div>
  );

  return (
    <form onSubmit={submit} onFocus={orderChecks.ready} noValidate className="space-y-3" aria-label="Delivery details">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="eyebrow">Delivery details</p>
        {!customer && (
          <Link href="/account/sign-in?next=/cart" onClick={keepDraft} className="text-xs font-semibold text-accent underline underline-offset-4">
            Sign in for saved addresses
          </Link>
        )}
      </div>
      {mustSignIn && (
        <div className="rounded-sm border border-accent/40 bg-accent/5 p-3 text-sm text-chalk" role="note">
          Sign in to place your order. {upiOn ? "Then pay by UPI" : "You pay in cash or UPI when it arrives"}{upiOn && cod.enabled ? `, or in cash on delivery up to ${rupees(cod.max)}.` : "."}
          <Link href="/account/sign-in?next=/cart" onClick={keepDraft} className="btn btn-primary btn-sm btn-block mt-3">
            Sign in or create an account
          </Link>
        </div>
      )}
      {saved.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="label">Deliver to</legend>
          {saved.map((a) => (
            <label key={a.id} className={`flex cursor-pointer items-start gap-3 rounded-sm border p-3 text-xs ${chosen === a.id ? "border-accent" : "border-tint/15"}`}>
              <input type="radio" name={`${uid}-addr`} checked={chosen === a.id} onChange={() => pick(a)} className="mt-0.5 accent-[var(--accent)]" />
              <span className="min-w-0 text-ash">
                <span className="font-semibold text-chalk">{a.label}</span> · {a.name}
                <br />
                {a.address}, {a.city}, {a.state} {a.pincode}
              </span>
            </label>
          ))}
          <label className={`flex cursor-pointer items-center gap-3 rounded-sm border p-3 text-xs ${chosen === "new" ? "border-accent" : "border-tint/15"}`}>
            <input type="radio" name={`${uid}-addr`} checked={chosen === "new"} onChange={() => pick("new")} className="accent-[var(--accent)]" />
            <span className="font-semibold text-chalk">A different address</span>
          </label>
        </fieldset>
      )}
      {field("name", "Full name", { autoComplete: "name", maxLength: 80 })}
      {field("mobile", "Mobile", { type: "tel", inputMode: "tel", autoComplete: "tel-national", maxLength: 16, placeholder: "10-digit number" })}
      {field("email", "Email (optional)", { type: "email", autoComplete: "email", maxLength: 254 })}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <DetectLocation onDetect={detected} disabled={payBusy} />
        {point && <span className="text-xs text-ash">Location added for live rider tracking</span>}
      </div>
      {field("address", "Address", { autoComplete: "street-address", maxLength: 240, placeholder: "House, street, area" })}
      <div className="grid grid-cols-2 gap-3">
        {field("city", "City", { autoComplete: "address-level2", maxLength: 60 })}
        {field("pincode", "Pincode", { inputMode: "numeric", autoComplete: "postal-code", maxLength: 6 })}
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-state`}>
          State
        </label>
        <select
          id={`${uid}-state`}
          className="field"
          value={values.state}
          onChange={set("state")}
          autoComplete="address-level1"
          aria-invalid={Boolean(errors.state)}
          aria-describedby={errors.state ? `${uid}-state-err` : undefined}
        >
          <option value="">Select state</option>
          {INDIAN_STATES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        {errors.state && (
          <p id={`${uid}-state-err`} className="mt-1 text-xs text-danger">
            {errors.state}
          </p>
        )}
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-notes`}>
          Notes (optional)
        </label>
        <textarea
          id={`${uid}-notes`}
          className="field py-3"
          rows={2}
          maxLength={300}
          value={values.notes}
          onChange={set("notes")}
          placeholder="Your car model, fitment questions…"
        />
        {errors.notes && <p className="mt-1 text-xs text-danger">{errors.notes}</p>}
      </div>

      {customer && chosen === "new" && saved.length < ADDRESS_MAX && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-xs text-ash">
          <input type="checkbox" checked={saveNew} onChange={(e) => setSaveNew(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
          Save this address to my account
        </label>
      )}

      <div className="pt-1">
        <p className="label">Payment</p>
        <div className="space-y-2" role="radiogroup" aria-label="Payment method">
          {upiOn && (
            <label className={`flex cursor-pointer gap-3 rounded-sm border p-3 text-xs ${payWith === "upi" ? "border-accent" : "border-tint/10"} ${customer ? "" : "cursor-not-allowed opacity-60"}`}>
              <input type="radio" name="pay" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={payWith === "upi"} disabled={!customer || payBusy} onChange={() => setMethod("upi")} />
              <span>
                <span className="flex items-center gap-1.5 font-semibold text-chalk">
                  <Icon name="shield" size={14} />
                  Pay by UPI
                </span>
                {!customer && <span className="mt-0.5 block text-ash">Sign in to pay by UPI.</span>}
              </span>
            </label>
          )}
          {/* With online payment off, the other ways are simply how to pay: no greyed-out choice. */}
          {!(onlineEnabled === false && (cod.enabled || upiOn)) && (
          <label className={`flex cursor-pointer gap-3 rounded-sm border p-3 text-xs ${payWith === "online" ? "border-accent" : "border-tint/10"} ${onlineEnabled === false ? "cursor-not-allowed opacity-60" : ""}`}>
            <input type="radio" name="pay" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={payWith === "online"} disabled={onlineEnabled !== true || payBusy} onChange={() => setMethod("online")} />
            <span>
              <span className="flex items-center gap-1.5 font-semibold text-chalk">
                <Icon name="shield" size={14} />
                Pay online now
              </span>
              <span className="mt-0.5 block text-ash">
                {onlineEnabled === null
                  ? "Checking…"
                  : onlineEnabled
                    ? "UPI, cards, netbanking and wallets, secured by Razorpay."
                    : DEV
                      ? "Online payment not configured (set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET)."
                      : "Online payment isn't available right now."}
              </span>
            </span>
          </label>
          )}
          {cod.enabled && (
            <label className={`flex cursor-pointer gap-3 rounded-sm border p-3 text-xs ${payWith === "cod" ? "border-accent" : "border-tint/10"} ${codBlocked ? "cursor-not-allowed opacity-60" : ""}`}>
              <input type="radio" name="pay" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={payWith === "cod"} disabled={codBlocked || payBusy} onChange={() => setMethod("cod")} />
              <span>
                <span className="font-semibold text-chalk">Cash on delivery</span>
                <span className="mt-0.5 block text-ash">
                  {!customer ? (
                    <>
                      <Link href="/account/sign-in?next=/cart" onClick={keepDraft} className="font-semibold text-accent underline underline-offset-2">Sign in</Link> to use cash on delivery.
                    </>
                  ) : codTooBig ? (
                    `For orders up to ${rupees(cod.max)}.${upiOn ? " Please pay this one by UPI." : ""}`
                  ) : (
                    "Pay in cash or UPI when your order arrives. We may call to confirm it."
                  )}
                </span>
              </span>
            </label>
          )}
        </div>
      </div>

      {formError && (
        <p role="alert" className="text-xs text-danger">
          {formError}
        </p>
      )}
      {held && phase === "dismissed" && (
        <div role="status" className="card border-gold/30 p-3 text-xs leading-relaxed text-chalk">
          Payment not completed. Order <span className="font-semibold tnum">{held.number}</span> is held for {holdMinutes(customerId)} minutes:
          pay below to finish it{cod.enabled ? ", or choose another way to pay" : ""}. Nothing has been charged unless Razorpay told you so.
        </div>
      )}
      {payError && (
        <p role="alert" className="text-xs text-danger">
          {payError}
        </p>
      )}
      {phase === "verifying" && (
        <p role="status" className="text-xs text-ash">
          Payment received by Razorpay. Confirming your order…
        </p>
      )}
      {noInstall && (
        <div role="status" className="card border-gold/30 p-3 text-xs leading-relaxed text-chalk">
          <p>{noInstallIn(values.city)}</p>
          <button type="button" className="btn btn-outline btn-sm mt-2 min-h-10" onClick={() => reprice(lines.map((l) => ({ id: l.id, price: l.price, install: null })))}>
            Order without installation
          </button>
        </div>
      )}
      {unavailable > 0 && (
        <p role="status" className="text-xs text-danger">
          Remove the {unavailable === 1 ? "item" : `${unavailable} items`} marked in your cart to pay.
        </p>
      )}
      {mustSignIn ? (
        <Link href="/account/sign-in?next=/cart" onClick={keepDraft} className="btn btn-primary btn-block">
          Sign in to place your order
        </Link>
      ) : (
      <button type="submit" disabled={payBusy || blocked || payWith === null || (payWith === "cod" ? codBlocked : payWith === "online" && onlineEnabled !== true)} aria-busy={payBusy} className="btn btn-primary btn-block">
        <Icon name="shield" size={16} />
        {payWith === "cod"
          ? phase === "creating"
            ? "Placing your order…"
            : `Place order · ${rupees(totals.total)} cash on delivery`
          : payWith === "upi"
          ? phase === "creating"
            ? "Placing your order…"
            : `Continue to pay ${rupees(totals.total)} by UPI`
          : phase === "creating"
          ? "Starting secure payment…"
          : phase === "open"
            ? "Waiting for payment…"
            : phase === "verifying"
              ? "Confirming payment…"
              : held && phase === "dismissed"
                ? `Try payment again · ${rupees(totals.total)}`
                : `Pay ${rupees(totals.total)} securely`}
      </button>
      )}
    </form>
  );
}
