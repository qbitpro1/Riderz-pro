"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useAccount } from "@/components/account/AccountContext";
import { cancelWish, waitingWish, watchWishlist } from "./wishlistStore";

/**
 * "Sign in to save this": a signed-out shopper who taps a heart is asked to sign in or create an account.
 * The product waits (wishlistStore) and is saved once they are in; closing the box forgets it. One box for
 * every heart on the page.
 */
export function WishlistSignIn() {
  const wish = useSyncExternalStore(watchWishlist, waitingWish, () => null);
  const { customer, ready } = useAccount();
  const dialog = useRef<HTMLDialogElement>(null);
  const keep = useRef(false);
  const path = usePathname();
  const query = useSearchParams().toString();

  useEffect(() => {
    // Signed in after all (the tap came before the page knew): AccountSync saves it.
    if (wish && ready && !customer && !dialog.current?.open) dialog.current?.showModal();
  }, [wish, ready, customer]);

  const next = encodeURIComponent(path + (query ? `?${query}` : ""));
  // Following a link closes the box but keeps the product waiting.
  const leave = () => {
    keep.current = true;
    dialog.current?.close();
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="wishlist-sign-in"
      onClose={() => {
        if (!keep.current) cancelWish();
        keep.current = false;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current?.close();
      }}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] border border-tint/12 bg-carbon p-0 text-chalk backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <div className="p-5 md:p-6">
        <div className="flex items-start justify-between gap-4">
          <p id="wishlist-sign-in" className="font-display text-xl font-extrabold tracking-tight">
            Sign in to save this
          </p>
          <button type="button" className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center text-ash hover:text-accent" aria-label="Close" onClick={() => dialog.current?.close()}>
            ✕
          </button>
        </div>
        {wish && <p className="mt-1 line-clamp-2 text-sm font-semibold">{wish.title}</p>}
        <p className="mt-2 text-sm text-ash">Your wishlist is kept in your account, so you find it on every device.</p>
        <div className="mt-5 grid gap-3">
          <Link href={`/account/sign-in?next=${next}`} onClick={leave} className="btn btn-primary btn-block">
            Sign in
          </Link>
          <Link href={`/account/sign-in?new=1&next=${next}`} onClick={leave} className="btn btn-outline btn-block">
            Create an account
          </Link>
        </div>
      </div>
    </dialog>
  );
}
