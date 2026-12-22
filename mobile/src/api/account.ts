import type { Address, OrderSummary } from "@contract";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/stores/session";
import { api } from "./client";
import { queryClient } from "./queries";

/** Keyed by the account, so nobody ever sees the last shopper's addresses or orders. */
const useAccount = () => useSession((s) => s.session?.customer.id);

export function useAddresses() {
  const id = useAccount();
  return useQuery({ queryKey: ["addresses", id], queryFn: ({ signal }) => api<{ addresses: Address[] }>("/me/addresses", { signal }), select: (d) => d.addresses, enabled: id !== undefined });
}

export function useOrders() {
  const id = useAccount();
  return useQuery({ queryKey: ["orders", id], queryFn: ({ signal }) => api<{ orders: OrderSummary[] }>("/me/orders", { signal }), select: (d) => d.orders, enabled: id !== undefined, staleTime: 0 });
}

export const refreshAddresses = () => queryClient.invalidateQueries({ queryKey: ["addresses"] });
export const refreshOrders = () => queryClient.invalidateQueries({ queryKey: ["orders"] });
