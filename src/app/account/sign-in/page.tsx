import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/account/SignInForm";
import { currentCustomer } from "@/lib/server/customers";
import { safeNext } from "@/lib/account/types";
import { googleEnabled } from "@/lib/server/google-auth";
import { otpDeliveryAvailable } from "@/lib/server/otp";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Riderzpro to place orders, track them and see your saved addresses and products.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type Search = { next?: string | string[]; error?: string | string[]; new?: string | string[] };

const GOOGLE_ERRORS: Record<string, string> = {
  google_cancelled: "Google sign-in was cancelled.",
  google_expired: "That Google sign-in took too long. Please try again.",
  google_failed: "Google sign-in didn't work. Please try again, or use another way to sign in.",
  google_busy: "Too many attempts. Please wait a few minutes and try again.",
  google_off: "Google sign-in isn't available yet. Please sign in another way.",
};
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function SignInPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const next = safeNext(first(search.next));
  const problem = GOOGLE_ERRORS[first(search.error) ?? ""] ?? null;
  if (await currentCustomer()) redirect(next);
  return (
    <section className="shell pb-16 pt-28 md:pb-24 md:pt-36">
      <SignInForm next={next} google={googleEnabled()} codes={{ mobile: otpDeliveryAvailable("mobile"), email: otpDeliveryAvailable("email") }} problem={problem} startNew={first(search.new) === "1"} />
    </section>
  );
}
