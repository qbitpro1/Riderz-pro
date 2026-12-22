import type { PersistQueryClientOptions, Persister } from "@tanstack/react-query-persist-client";
import { readSaved, save } from "@/lib/storage";
import { KEPT } from "./queries";

const NAME = "last-seen";

const persister: Persister = {
  persistClient: (client) => save(NAME, JSON.stringify(client)),
  restoreClient: () => {
    try {
      return JSON.parse(readSaved(NAME) ?? "null") ?? undefined;
    } catch {
      return undefined;
    }
  },
  removeClient: () => save(NAME, "null"),
};

export const persistOptions: Omit<PersistQueryClientOptions, "queryClient"> = {
  persister,
  maxAge: 7 * 24 * 60 * 60_000,
  // Raise when an answer changes its shape, so an updated app doesn't read an old one.
  buster: "1",
  dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === "success" && KEPT.has(String(q.queryKey[0])) },
};
