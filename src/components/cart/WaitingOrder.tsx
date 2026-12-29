import Link from "next/link";
import { rupees } from "@/lib/format";
import type { WaitingUpi } from "./attempt";

/**
 * In the cart instead of the checkout form while the order made from it waits for its UPI payment: the cart
 * stays as it was, and nobody orders (or pays) twice by coming back.
 */
export function WaitingOrder({ order, onAgain }: { order: WaitingUpi; onAgain: () => void }) {
  return (
    <section aria-labelledby="waiting-h">
      <h2 id="waiting-h" className="font-display text-base font-extrabold text-chalk">Your order is waiting for payment</h2>
      <p className="mt-2 text-sm text-ash">
        Order <span className="font-semibold text-chalk tnum">{order.number}</span>, <span className="font-semibold text-chalk tnum">{rupees(order.total)}</span> by UPI. Already paid? Send
        the payment screenshot on the payment page; don&apos;t pay again.
      </p>
      <Link href={`/account/orders/${order.number}`} className="btn btn-primary btn-block mt-4">
        Open the payment page
      </Link>
      <button type="button" onClick={onAgain} className="mt-2 inline-flex min-h-11 w-full items-center justify-center text-xs text-ash underline underline-offset-4 hover:text-accent">
        Change my order instead
      </button>
    </section>
  );
}
