import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { VendorAuth } from "@/components/vendor/auth/VendorAuth";
import { pageMeta } from "@/lib/data/seo";
import { currentVendor } from "@/lib/server/session";
import { vendorHome } from "@/lib/vendor/types";

export const metadata: Metadata = pageMeta({
  title: "Offline Store: Your Shop's Stock on a Screen",
  description: "For car and bike accessory shops: upload your stock, keep it up to date and show all of it to customers on a tablet or TV in your own shop.",
  path: "/offline-store",
});

export const dynamic = "force-dynamic";

type Search = { mode?: string | string[]; next?: string | string[] };
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Sign-in and sign-up of the Offline Store, an account of its own: nothing to do with selling on the website (/vendor/auth). */
export default async function OfflineStorePage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const vendor = await currentVendor();
  // Signed in as an online seller: this is the page to change to an Offline Store login.
  if (vendor?.storeOnly) redirect(vendorHome(vendor));
  return (
    <div className="shell pb-16 pt-28 md:pb-24 md:pt-36">
      <VendorAuth door="store" initialMode={first(sp.mode) === "signup" ? "signup" : "signin"} next={first(sp.next) ?? null} />
    </div>
  );
}
