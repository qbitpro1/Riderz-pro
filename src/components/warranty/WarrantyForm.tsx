"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useAccount } from "@/components/account/AccountContext";
import { CopyCode } from "@/components/offers/CopyCode";
import { CheckField, focusFirstInvalid, Notice, SelectField, TextField, validate, type FieldErrors } from "@/components/vendor/auth/fields";
import { NO_CONNECTION, warrantyChecks } from "@/lib/client/checks";
import { SITE } from "@/lib/data/site";
import { api, ApiFailure } from "@/lib/vendor/client";
import { dayText, OFFERS_LABEL, OFFERS_NOTE, PRODUCTS, SHOPS, type Registered, type Shop } from "@/lib/warranty/types";

const EMPTY = { name: "", mobile: "", product: "", productName: "", vehicle: "", boughtFrom: "", orderRef: "", boughtOn: "" };

/** The registration form, and what the shopper gets back. `gift`: what the thank-you coupon gives, if there is one. */
export function WarrantyForm({ from, cars, today, oldest, gift }: { from: Shop | null; cars: string[]; today: string; oldest: string; gift: string | null }) {
  const uid = useId();
  const { customer } = useAccount();
  const [v, setV] = useState({ ...EMPTY, boughtFrom: from ?? "" });
  const [terms, setTerms] = useState(true);
  // Never ticked for them: offers go only to people who asked for them (OFFERS_LABEL).
  const [offers, setOffers] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Registered | null>(null);
  const [touched, setTouched] = useState<{ name?: true; mobile?: true }>({});
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (done) heading.current?.focus();
  }, [done]);

  // A signed-in customer's name and number are there already, until they type their own.
  const name = touched.name ? v.name : v.name || customer?.name || "";
  const mobile = touched.mobile ? v.mobile : v.mobile || customer?.mobile || "";

  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => {
    const { value } = e.target;
    setV((x) => ({ ...x, [k]: value }));
    if (k === "name" || k === "mobile") setTouched((t) => ({ ...t, [k]: true }));
    setErrors((x) => {
      const rest = { ...x };
      delete rest[k];
      return rest;
    });
  };
  const id = (k: string) => `${uid}-${k}`;
  const perk = gift ? `Get a coupon for ${gift} your next order.` : `Deals on covers and accessories for your ${v.vehicle.trim() || "car or bike"}.`;

  /** Skipped the box: asked once more, on the next screen. The same purchase sent again only adds the yes. */
  async function sayYes() {
    setBusy(true);
    setError(null);
    try {
      const { registration } = await api<{ registration: Registered }>("/api/warranty", { body: { ...v, name, mobile, terms: true, offers: true } });
      setDone(registration);
    } catch (err) {
      setError(err instanceof ApiFailure ? err.message : NO_CONNECTION);
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const form = e.currentTarget;
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const checks = await warrantyChecks.get();
      if (!checks) return setError(NO_CONNECTION);
      const input = { ...v, name, mobile, terms, offers };
      const r = validate(checks.registrationSchema, input);
      if (!r.ok) {
        setErrors(r.fields);
        focusFirstInvalid(form);
        return;
      }
      setErrors({});
      const { registration } = await api<{ registration: Registered }>("/api/warranty", { body: input });
      setDone(registration);
    } catch (err) {
      setError(err instanceof ApiFailure ? err.message : NO_CONNECTION);
      if (err instanceof ApiFailure) setErrors(err.fields);
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <div className="card mt-8 space-y-4 p-5 md:p-6">
        <h2 ref={heading} tabIndex={-1} className="display-3 outline-none">REGISTERED</h2>
        <p className="text-sm text-ash">Your registration number:</p>
        <p className="font-display text-2xl font-extrabold tracking-wide" data-testid="registration">{done.number}</p>
        {done.until && <p className="text-sm">Your warranty runs until <strong>{dayText(done.until)}</strong>.</p>}
        <p className="text-sm text-ash">
          Take a screenshot of this page and keep your bill. For help with fitting or a claim, call <a href={SITE.phoneHref} className="whitespace-nowrap text-accent underline underline-offset-4">{SITE.phone}</a> or{" "}
          <Link href="/contact" className="text-accent underline underline-offset-4">send us a message</Link> with this number.
        </p>
        {!done.offers && (
          <div className="rounded-sm border-2 border-accent/50 bg-accent/5 p-4">
            <p className="text-base font-bold text-chalk">Want to hear about new offers?</p>
            <p className="mt-1 text-sm text-ash">{perk} {OFFERS_NOTE}</p>
            {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
            <button type="button" className="btn btn-primary btn-sm mt-3" disabled={busy} onClick={sayYes}>{busy ? "Saving…" : "Yes, keep me updated"}</button>
          </div>
        )}
        {done.coupon && (
          <div className="border-t border-tint/10 pt-4">
            <p className="text-sm">
              Thank you. Here is {done.coupon.offer} your next order on Riderzpro{done.coupon.minOrder > 0 ? `, from ₹${done.coupon.minOrder.toLocaleString("en-IN")}` : ""}:
            </p>
            <p className="mt-3 flex flex-wrap items-center gap-3"><span className="border border-dashed border-accent/60 px-3 py-1.5 font-display text-lg font-extrabold tracking-wider">{done.coupon.code}</span><CopyCode code={done.coupon.code} /></p>
            <p className="mt-2 text-xs text-ash">Works on Riderzpro&apos;s own products, once you are signed in.</p>
          </div>
        )}
        {done.offers && <p className="text-xs text-ash">We&apos;ll send offers on WhatsApp. To stop them, reply STOP to any of them, or call or write to us.</p>}
        <div className="flex flex-wrap gap-3 pt-1">
          <Link href="/shop" className="btn btn-primary btn-sm">See accessories</Link>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => { setV((x) => ({ ...EMPTY, name: x.name, mobile: x.mobile, boughtFrom: x.boughtFrom })); setOffers(false); setDone(null); }}>
            Register another
          </button>
        </div>
      </div>
    );

  const onCar = v.product === "car_cover";
  return (
    <form onSubmit={submit} onFocus={warrantyChecks.ready} noValidate className="card mt-8 space-y-4 p-5 md:p-6" aria-label="Register your product">
      {error && <Notice tone="error">{error}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField id={id("product")} label="What did you buy?" value={v.product} onChange={set("product")} error={errors.product}>
          <option value="">Choose</option>
          {PRODUCTS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </SelectField>
        <TextField id={id("vehicle")} label={onCar ? "Car model" : v.product === "bike_cover" ? "Bike or scooter model" : "Car or bike model"} placeholder={v.product === "bike_cover" ? "Honda Activa" : "Hyundai Creta"} value={v.vehicle} onChange={set("vehicle")} maxLength={80} list={onCar ? id("cars") : undefined} autoComplete="off" error={errors.vehicle} />
        {onCar && <datalist id={id("cars")}>{cars.map((c) => <option key={c} value={c} />)}</datalist>}
        {v.product === "other" && <TextField className="sm:col-span-2" id={id("productName")} label="Product name" value={v.productName} onChange={set("productName")} maxLength={120} error={errors.productName} />}
        <SelectField id={id("boughtFrom")} label="Where did you buy it?" value={v.boughtFrom} onChange={set("boughtFrom")} error={errors.boughtFrom}>
          <option value="">Choose</option>
          {SHOPS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </SelectField>
        <TextField id={id("boughtOn")} label="When did you buy it?" type="date" min={oldest} max={today} value={v.boughtOn} onChange={set("boughtOn")} error={errors.boughtOn} />
        <TextField id={id("name")} label="Your name" value={name} onChange={set("name")} maxLength={80} autoComplete="name" error={errors.name} />
        <TextField id={id("mobile")} label="Mobile number" type="tel" inputMode="tel" value={mobile} onChange={set("mobile")} maxLength={16} autoComplete="tel-national" error={errors.mobile} />
        <TextField className="sm:col-span-2" id={id("orderRef")} label="Order number" optional value={v.orderRef} onChange={set("orderRef")} maxLength={40} autoComplete="off" hint="It's on your bill or in the app you ordered from." error={errors.orderRef} />
      </div>
      <div className="border-t border-tint/10 pt-4">
        <CheckField id={id("terms")} checked={terms} onChange={(e) => setTerms(e.target.checked)} error={terms ? undefined : errors.terms}>
          I agree to Riderzpro&apos;s <Link href="/legal/terms" target="_blank" className="text-accent underline underline-offset-4">terms and conditions</Link>.
        </CheckField>
      </div>
      <label htmlFor={id("offers")} className={`flex cursor-pointer items-start gap-3 rounded-sm border-2 p-4 transition-colors ${offers ? "border-accent bg-accent/10" : "border-accent/50 bg-accent/5 hover:border-accent"}`}>
        <input id={id("offers")} type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--accent)]" checked={offers} onChange={(e) => setOffers(e.target.checked)} />
        <span>
          <span className="block text-base font-bold leading-snug text-chalk">{OFFERS_LABEL}</span>
          <span className="mt-1 block text-sm leading-snug text-ash">{perk}</span>
        </span>
      </label>
      <button type="submit" className="btn btn-primary btn-block" disabled={busy} aria-busy={busy}>{busy ? "Registering…" : "Register"}</button>
    </form>
  );
}
