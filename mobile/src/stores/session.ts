import type { Customer, SignedIn } from "@contract";
import { create } from "zustand";
import { keepSecret, readSecret } from "@/platform/vault";

const NAME = "session";
type Session = {
  token: string;
  customer: Customer;
  /** The phone's cart has been merged into the account's. Until then neither may replace the other. */
  joined: boolean;
};

function read(): Session | null {
  try {
    const s = JSON.parse(readSecret(NAME) ?? "null") as Session | null;
    return s?.token && s.customer ? s : null;
  } catch {
    return null;
  }
}

type SessionState = {
  session: Session | null;
  begin: (s: Pick<SignedIn, "token" | "customer">) => void;
  update: (customer: Customer) => void;
  /** The merge is done, for this sign-in and no other. */
  markJoined: (token: string) => void;
  end: () => void;
};

/** Who is signed in. The cart, my car and the wishlist are not part of it, so signing out keeps them. */
export const useSession = create<SessionState>()((set, get) => {
  const put = (session: Session | null) => {
    keepSecret(NAME, session && JSON.stringify(session));
    set({ session });
  };
  return {
    session: read(),
    begin: ({ token, customer }) => put({ token, customer, joined: get().session?.customer.id === customer.id ? get().session!.joined : false }),
    update: (customer) => {
      const { session } = get();
      if (session) put({ ...session, customer });
    },
    markJoined: (token) => {
      const { session } = get();
      if (session?.token === token) put({ ...session, joined: true });
    },
    end: () => put(null),
  };
});

export const useMe = (): Customer | null => useSession((s) => s.session?.customer ?? null);
