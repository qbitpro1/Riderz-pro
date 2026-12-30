"use client";

import { Icon } from "@/components/ui/Icon";
import { useAccount } from "@/components/account/AccountContext";
import { askToSave, useWishlist, type WishlistInput } from "./wishlistStore";

/**
 * Heart toggle. `overlay` sits over a card photo (own solid surface so it reads
 * on any image); `inline` is text + icon for the buy box.
 */
export function WishlistButton({
  item,
  variant,
  className = "",
}: {
  item: WishlistInput;
  /** "card": the 44px round button on listing cards. */
  variant: "overlay" | "inline" | "card";
  className?: string;
}) {
  const { has, toggle, ready } = useWishlist();
  const { customer } = useAccount();
  const saved = ready && has(item.slug);
  // Saving needs an account (WishlistSignIn asks); taking off what an earlier visit saved here does not.
  const press = () => (customer || saved ? toggle(item) : askToSave(item));
  /* Stable name; `aria-pressed` carries the state. Flipping both would read as a double toggle. */
  const label = "Save to wishlist";
  const heart = <Icon name="heart" size={18} filled={saved} className={saved ? "text-accent" : ""} />;
  const focus =
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

  if (variant === "card") {
    return (
      <button
        type="button"
        aria-pressed={saved}
        aria-label={label}
        title={label}
        onClick={press}
        className={`z-10 grid h-11 w-11 place-items-center rounded-full border border-cl-line bg-cl-surface text-cl-ink shadow-sm transition-colors duration-150 hover:border-cl-ink ${className}`}
      >
        <Icon name="heart" size={18} filled={saved} />
      </button>
    );
  }

  if (variant === "overlay") {
    return (
      <button
        type="button"
        aria-pressed={saved}
        aria-label={label}
        title={label}
        onClick={press}
        className={`z-10 grid h-10 w-10 place-items-center rounded-full border border-tint/10 bg-void/85 text-chalk transition-colors duration-150 hover:text-accent ${focus} ${className}`}
      >
        {heart}
      </button>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={press}
      className={`inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-ash transition-colors duration-150 hover:text-accent ${focus} ${className}`}
    >
      {heart}
      {label}
    </button>
  );
}
