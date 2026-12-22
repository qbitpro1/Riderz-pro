import "server-only";

import type { SignedIn } from "@contract";
import { customerForToken } from "@/lib/server/customers";
import { ApiError } from "@/lib/server/http";

/** What every way of signing in answers with. */
export async function signedIn(token: string | null, created: boolean): Promise<SignedIn> {
  const customer = token ? await customerForToken(token, "app") : null;
  if (!token || !customer) throw new ApiError(500, "server_error", "Something went wrong. Please try signing in again.");
  return { token, customer, created };
}
