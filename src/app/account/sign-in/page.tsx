import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/account/SignInForm";
import { currentCustomer } from "@/lib/server/customers";
import { safeNext } from "@/lib/account/types";
import { googleEnabled } from "@/lib/server/google-auth";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Riderzpro with a one-time code to see your orders, addresses and saved products.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type Search = { next?: string | string[]; error?: string | string[] };

const GOOGLE_ERRORS: Record<string, string> = {
  google_cancelled: "Google sign-in was cancelled.",
  google_expired: "That Google sign-in took too long. Please try again.",
  google_failed: "Google sign-in didn't work. Please try again, or sign in with a code.",
  google_busy: "Too many attempts. Please wait a few minutes and try again.",
  google_off: "Google sign-in isn't available yet. Sign in with a code.",
};
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function SignInPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const next = safeNext(first(search.next));
  const problem = GOOGLE_ERRORS[first(search.error) ?? ""] ?? null;
  if (await currentCustomer()) redirect(next);
  return (
    <section className="shell pb-16 pt-28 md:pb-24 md:pt-36">
      <SignInForm next={next} google={googleEnabled()} problem={problem} />
    </section>
  );
}
