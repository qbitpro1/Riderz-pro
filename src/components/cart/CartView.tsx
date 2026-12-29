"use client";

import { useGst } from "@/components/tax/GstContext";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { InlineScript } from "@/components/theme/InlineScript";
import { CART_KEY, useCart } from "./CartContext";
import { useAccount } from "@/components/account/AccountContext";
import { rupees } from "@/lib/format";
import { EnquiryButton } from "@/components/enquiry/Enquiry";
import { DISPATCH_PROMISE, shippingFor } from "@/lib/store/shipping";
import { useDelivery } from "./DeliveryContext";
import { CartThumb } from "./CartThumb";
import { CheckoutButton } from "./CheckoutButton";
import { CheckoutForm, type PlacedOrder } from "./CheckoutForm";
import { CouponBox, fetchQuote } from "./CouponBox";
import type { CouponQuote } from "@/lib/coupons/types";
import { forgetAttempt, waitingUpi, type WaitingUpi } from "./attempt";
import { WaitingOrder } from "./WaitingOrder";
import { api, ApiFailure } from "@/lib/vendor/client";
import type { UpiCustomerView } from "@/lib/payments/upi";
import { LineAvailability, unavailableSummary, useCartAvailability } from "./CartAvailability";

export function CartView() {
  const gst = useGst();
  const delivery = useDelivery();
  const router = useRouter();
  const { lines, subtotal, installTotal, setQty, remove, take, clear, ready, synced, count } = useCart();
  const availability = useCartAvailability(lines);
  const { problems } = availability;
  /** Every marked line fixed at once: unavailable ones removed, short ones lowered to what is left. */
  const fixAll = () => {
    for (const p of problems) {
      if (p.state === "short" && p.left) setQty(p.id, p.left);
      else remove(p.id);
    }
  };
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  const { customer } = useAccount();
  /** The order made from this cart that still waits for its UPI payment. */
  const [waiting, setWaiting] = useState<WaitingUpi | null>(null);
  const [again, setAgain] = useState(false);
  useEffect(() => {
    if (!synced) return;
    const w = waitingUpi();
    if (!w) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- from browser storage, then checked with the server
    setWaiting(w);
    let live = true;
    // It may have been paid on another device, or run out, since.
    api<{ order: { status: string }; upi: UpiCustomerView | null }>(`/api/account/orders/${encodeURIComponent(w.number)}`)
      .then(({ order, upi }) => {
        if (!live || (order.status === "placed" && (upi?.status === "waiting" || upi?.status === "rejected"))) return;
        forgetAttempt();
        setWaiting(null);
        if (order.status !== "cancelled") take(w.lines);
      })
      .catch((err: unknown) => {
        if (!live || !(err instanceof ApiFailure) || err.status !== 404) return;
        forgetAttempt();
        setWaiting(null);
      });
    return () => {
      live = false;
    };
  }, [synced, take]);
  const [coupon, setCoupon] = useState<CouponQuote | null>(null);
  const [couponNote, setCouponNote] = useState<string | null>(null);

  // The cart changed: ask again what the applied code takes off (or drop it, with a note).
  const cartKey = lines.map((l) => `${l.id}:${l.qty}:${l.install ? 1 : 0}`).join("|");
  const lastKey = useRef(cartKey);
  useEffect(() => {
    if (lastKey.current === cartKey) return;
    lastKey.current = cartKey;
    if (!coupon || lines.length === 0) return;
    let live = true;
    fetchQuote(coupon.code, lines)
      .then((q) => live && setCoupon(q))
      .catch((err: unknown) => {
        if (!live) return;
        setCoupon(null);
        setCouponNote(err instanceof Error ? `${coupon.code} was removed: ${err.message}` : `${coupon.code} was removed.`);
      });
    return () => {
      live = false;
    };
  }, [cartKey, coupon, lines]);

  if (!ready) return <CartBeforeReady />;

  if (placed) {
    const heading =
      placed.payment === "upi"
        ? "Order held · now pay by UPI"
        : placed.payment === "cod"
        ? "Order placed · cash on delivery"
        : placed.payment === "paid"
        ? "Payment received · order confirmed"
        : placed.payment === "confirming"
          ? "Payment received · confirming"
          : "Payment received after the order expired";
    return (
      <div className="card mx-auto max-w-xl p-8 text-center" role="status">
        <Icon name={placed.payment === "refund_due" ? "shield" : "check"} size={32} className="mx-auto text-accent" />
        <p className="eyebrow mt-4">{heading}</p>
        <p className="mt-2 font-display text-3xl font-extrabold tnum">{placed.number}</p>
        <p className="mt-2 text-sm text-ash">
          {placed.payment === "paid" && (
            <>Paid {rupees(placed.total)}{gst ? ", inclusive of GST" : ""}. Thank you! We&apos;ll keep you posted as your order is packed and shipped.</>
          )}
          {placed.payment === "upi" && <>Opening the page with our QR code to pay {rupees(placed.total)}.</>}
          {placed.payment === "cod" && (
            <>Pay {rupees(placed.total)}{gst ? ", inclusive of GST," : ""} when it arrives. Thank you! We&apos;ll keep you posted as your order is packed and shipped.</>
          )}
          {placed.payment === "confirming" && (
            <>
              Razorpay has your payment of {rupees(placed.total)}. We&apos;re confirming it with them; this usually takes a minute.
              Please don&apos;t pay again.
            </>
          )}
          {placed.payment === "refund_due" && (
            <>
              Your payment of {rupees(placed.total)} arrived after this order had expired, so its items may no longer be held for you.
              We&apos;ll refund it in full, or contact us to place the order again.
            </>
          )}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {(placed.payment === "refund_due" || placed.payment === "confirming") && (
            <EnquiryButton
              topic="order"
              title="About your payment"
              className="btn btn-primary btn-sm"
              message={`Hi Riderzpro, about my online payment for order ${placed.number}.`}
            >
              Ask us about it
            </EnquiryButton>
          )}
          {customer && (
            <Link href={`/account/orders/${placed.number}`} className="btn btn-outline btn-sm">
              {placed.payment === "upi" ? "Open the payment page" : "View in your account"}
            </Link>
          )}
          <Link href="/shop" className="btn btn-outline btn-sm">
            Continue shopping
          </Link>
        </div>
      </div>
    );
  }

  if (lines.length === 0) {
    return <EmptyCart />;
  }

  const listShipping = shippingFor(subtotal, delivery);
  const shipping = coupon?.freeShipping ? 0 : listShipping;
  const discount = coupon?.discount ?? 0;
  const total = subtotal + installTotal + shipping - discount;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr] lg:items-start">
      <div>
      {problems.length > 0 && (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-sm border border-danger/40 bg-danger/10 px-4 py-3 text-sm">
          <span className="text-chalk">{unavailableSummary(problems.length)} Remove {problems.length === 1 ? "it" : "them"} to pay.</span>
          <button type="button" onClick={fixAll} className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">
            {problems.every((p) => p.state === "short") ? "Lower the quantities" : "Remove unavailable items"}
          </button>
        </div>
      )}
      <ul className="divide-y divide-tint/8 border-y border-tint/8">
        {lines.map((l) => (
          // Phones: picture and name on the first row, quantity · price · remove on the second, so the
          // name is not squeezed to one word per line. From sm up it is the original single row.
          <li key={l.id} className="grid grid-cols-[80px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 py-4 sm:flex sm:flex-wrap sm:gap-4">
            <CartThumb image={l.image} size={80} />
            <div className="min-w-0 flex-1">
              <Link href={l.href} className="text-sm font-semibold transition-colors hover:text-accent">
                {l.name}
              </Link>
              {l.variant && <p className="mt-0.5 text-xs text-ash">{l.variant}</p>}
              {l.seller && <p className="mt-0.5 text-xs text-dim">Sold by {l.seller.name}</p>}
              <p className="mt-0.5 text-xs text-dim tnum">
                {rupees(l.price)} each
                {l.install ? ` · installation ${rupees(l.install)}` : ""}
              </p>
              {availability.priceNote(l.id) && <p className="mt-0.5 text-xs font-semibold text-gold">{availability.priceNote(l.id)}</p>}
              <LineAvailability check={availability.problem(l.id)} name={l.name} onRemove={() => remove(l.id)} onReduce={(n) => setQty(l.id, n)} />
            </div>

            <div className="col-span-2 flex items-center gap-3 sm:contents">
            <div className="flex items-center border border-tint/12">
              <button
                type="button"
                aria-label={`Decrease ${l.name}`}
                onClick={() => setQty(l.id, l.qty - 1)}
                className="grid h-11 w-11 place-items-center text-ash hover:text-accent sm:h-10 sm:w-9"
              >
                <Icon name="minus" size={14} />
              </button>
              <span className="w-8 text-center font-display text-sm font-bold tnum">{l.qty}</span>
              <button
                type="button"
                aria-label={`Increase ${l.name}`}
                onClick={() => setQty(l.id, l.qty + 1)}
                className="grid h-11 w-11 place-items-center text-ash hover:text-accent sm:h-10 sm:w-9"
              >
                <Icon name="plus" size={14} />
              </button>
            </div>

            <p className="ml-auto w-24 shrink-0 text-right font-display text-base font-bold tnum sm:ml-0">
              {rupees((l.price + (l.install ?? 0)) * l.qty)}
            </p>

            <button
              type="button"
              onClick={() => remove(l.id)}
              aria-label={`Remove ${l.name}`}
              className="-mr-2 grid h-11 w-11 shrink-0 place-items-center text-dim transition-colors hover:text-danger sm:mr-0 sm:h-auto sm:w-auto"
            >
              <Icon name="close" size={16} />
            </button>
            </div>
          </li>
        ))}
      </ul>
      </div>

      <aside className="card p-5 lg:sticky lg:top-24">
        <p className="eyebrow mb-4">Order summary</p>
        <dl className="space-y-2 text-sm">
          <Row label={`Subtotal (${count} item${count === 1 ? "" : "s"})`} value={rupees(subtotal)} />
          {installTotal > 0 && <Row label="Installation" value={rupees(installTotal)} />}
          <Row label="Shipping" value={shipping === 0 ? "Free" : rupees(shipping)} />
          {discount > 0 && <Row label={`Coupon ${coupon?.code}`} value={`−${rupees(discount)}`} />}
        </dl>
        <p className="mt-2 text-[11px] text-ash">{DISPATCH_PROMISE}, with tracking in My orders.</p>
        <div className="mt-4 flex items-baseline justify-between border-t border-tint/8 pt-4">
          <span className="font-display text-sm font-bold uppercase tracking-[0.14em]">Total</span>
          <span className="font-display text-2xl font-extrabold tnum">{rupees(total)}</span>
        </div>
        <p className="mt-1 text-[11px] text-dim">{gst ? "Inclusive of GST" : "This is everything you pay"}</p>

        <CouponBox
          lines={lines}
          quote={coupon}
          onChange={(q) => {
            setCoupon(q);
            setCouponNote(null);
          }}
        />
        {couponNote && <p role="status" className="mt-2 text-xs text-gold">{couponNote}</p>}

        {shipping > 0 && (
          <p className="mt-3 text-xs text-accent tnum">
            Add {rupees(delivery.freeOver - subtotal)} more for free shipping.
          </p>
        )}

        <CheckoutButton lines={lines} className="mt-5" />
        <div className="mt-5 border-t border-tint/8 pt-5">
          {waiting && again && (
            <p className="mb-4 text-xs text-gold">If you order again, order {waiting.number} is cancelled. Already paid for it? Don&apos;t order again: <Link href={`/account/orders/${waiting.number}`} className="underline">send your screenshot</Link>.</p>
          )}
          {waiting && !again ? <WaitingOrder order={waiting} onAgain={() => setAgain(true)} /> : <CheckoutForm lines={lines} unavailable={problems.length} totals={{ subtotal, installTotal, shipping, total, discount, couponCode: coupon?.code }} onPlaced={(o) => {
              // Paying by UPI happens on the order's own page, which can be opened again from My orders.
              if (o.payment === "upi") router.push(`/account/orders/${o.number}`);
              setPlaced(o);
            }} onPriceChanged={availability.refresh} />}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-dim">
          How payment and refunds work:{" "}
          <Link href="/support/payments" className="underline hover:text-accent">
            payments page
          </Link>
          .
        </p>

        <div className="mt-5 flex justify-between border-t border-tint/8 pt-4">
          <Link href="/shop" className="inline-flex min-h-11 items-center text-xs text-ash underline underline-offset-4 hover:text-accent">
            Continue shopping
          </Link>
          <button type="button" onClick={clear} className="inline-flex min-h-11 items-center text-xs text-dim underline underline-offset-4 hover:text-danger">
            Empty cart
          </button>
        </div>
      </aside>
    </div>
  );
}

function EmptyCart() {
  return (
    <div className="card p-10 text-center">
      <Icon name="bag" size={32} className="mx-auto text-dim" />
      <p className="mt-4 font-display text-xl uppercase">Nothing in here yet</p>
      <p className="mx-auto mt-2 max-w-sm text-sm text-ash">
        Start with the accessories store, or tell us what you drive and we&apos;ll only show parts that
        fit.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/shop" className="btn btn-primary btn-sm">
          Shop accessories
        </Link>
        <Link href="/collections" className="btn btn-outline btn-sm">
          See collections
        </Link>
      </div>
    </div>
  );
}

/**
 * The cart is in this browser, so the server can't know it, and until React has started (a few seconds on
 * a slow phone) the page would only say it is loading. This one line looks while the page is read: an empty
 * cart says so at once, and one with products shows where they will be.
 */
const LOOK = `try{var c=JSON.parse(localStorage.getItem(${JSON.stringify(CART_KEY)})||"[]");document.currentScript.parentNode.dataset.cart=c.length?"full":"empty"}catch(e){}`;

function CartBeforeReady() {
  const bar = "rounded-sm bg-tint/8";
  return (
    <div className="group" aria-busy="true" suppressHydrationWarning>
      <InlineScript html={LOOK} />
      <div className="hidden group-data-[cart=empty]:block">
        <EmptyCart />
      </div>
      <div className="grid gap-6 group-data-[cart=empty]:hidden lg:grid-cols-[1.6fr_1fr] lg:items-start">
        <p className="sr-only" role="status">
          Loading your cart…
        </p>
        <div className="animate-pulse divide-y divide-tint/8 border-y border-tint/8 motion-reduce:animate-none" aria-hidden="true">
          {[0, 1].map((n) => (
            <div key={n} className="flex items-center gap-4 py-4">
              <div className={`h-20 w-20 shrink-0 ${bar}`} />
              <div className="flex-1 space-y-3">
                <div className={`h-4 w-3/4 ${bar}`} />
                <div className={`h-3 w-1/3 ${bar}`} />
              </div>
            </div>
          ))}
        </div>
        <div className="card animate-pulse space-y-4 p-5 motion-reduce:animate-none" aria-hidden="true">
          <div className={`h-4 w-1/2 ${bar}`} />
          <div className={`h-3 ${bar}`} />
          <div className={`h-3 ${bar}`} />
          <div className={`h-11 ${bar}`} />
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-ash">{label}</dt>
      <dd className="tnum">{value}</dd>
    </div>
  );
}
