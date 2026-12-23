import type { Metadata } from "next";
import { NewPasswordForm } from "@/components/account/NewPasswordForm";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Opened from the one-use link our team sends to a customer who forgot their password. */
export default function NewPasswordPage() {
  return (
    <section className="shell max-w-md pb-16 pt-28 md:pb-24 md:pt-36">
      <h1 className="display-3">Choose a new password</h1>
      <p className="mt-3 text-sm text-ash">You will be signed out on every other device.</p>
      <div className="card mt-6 p-5 sm:p-7">
        <NewPasswordForm />
      </div>
    </section>
  );
}
