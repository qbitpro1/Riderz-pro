import { ApiFailure } from "@/api/client";
import { EmptyState } from "@/ui";
import { Clock, RotateCcw, WifiOff } from "@/ui/icons";

/** What went wrong, in words, with a way to try again. Never a blank screen. */
export function Problem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const kind = error instanceof ApiFailure ? error.kind : "broken";
  if (kind === "offline") return <EmptyState icon={WifiOff} title="You're offline" body="Check your internet connection. Your cart is safe on this phone." action="Try again" onAction={onRetry} />;
  if (kind === "maintenance") return <EmptyState icon={Clock} title="Back in a few minutes" body="We're updating Riderzpro. Your cart is safe on this phone." action="Try again" onAction={onRetry} />;
  return <EmptyState icon={RotateCcw} title="That didn't load" body={error instanceof ApiFailure ? error.message : "Something went wrong. Please try again."} action="Try again" onAction={onRetry} />;
}
