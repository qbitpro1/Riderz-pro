import { useRouter } from "expo-router";
import { useEffect, useEffectEvent } from "react";
import { ApiFailure } from "@/api/client";
import { EmptyState } from "@/ui";
import { Clock, PackageOpen, RotateCcw, WifiOff } from "@/ui/icons";

const AGAIN_MS = 20_000;

/** What went wrong, in words, with a way to try again. Never a blank screen. */
export function Problem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const router = useRouter();
  const kind = error instanceof ApiFailure ? error.kind : "broken";
  const again = useEffectEvent(onRetry);
  // An update of the website ends by itself, and so does a tunnel: nobody should have to keep tapping.
  useEffect(() => {
    if (kind !== "maintenance" && kind !== "offline") return;
    const t = setInterval(() => again(), AGAIN_MS);
    return () => clearInterval(t);
  }, [kind]);
  if (kind === "offline") return <EmptyState icon={WifiOff} title="You're offline" body="Check your internet connection. Your cart is safe on this phone." action="Try again" onAction={onRetry} />;
  if (kind === "maintenance") return <EmptyState icon={Clock} title="Back in a few minutes" body="We're updating Riderzpro. Your cart is safe on this phone." action="Try again" onAction={onRetry} />;
  // It is gone, and asking again won't bring it back.
  if (error instanceof ApiFailure && error.status === 404) return <EmptyState icon={PackageOpen} title="Not here any more" body={error.message} action="Browse products" onAction={() => router.navigate("/categories")} />;
  return <EmptyState icon={RotateCcw} title="That didn't load" body={error instanceof ApiFailure ? error.message : "Something went wrong. Please try again."} action="Try again" onAction={onRetry} />;
}
