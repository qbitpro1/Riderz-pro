import { permanentRedirect } from "next/navigation";
import { DOORS } from "@/lib/vendor/types";

/** The Offline Store login's address until 30 Dec 2026; shops may have saved it on their screen. */
export default function OldOfflineStoreLogin(): never {
  permanentRedirect(DOORS.store);
}
