import type { Address, Help, InvoiceAnswer, Order, OrderSummary, Ticket, Tracking } from "@contract";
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

export function useOrder(number: string) {
  const id = useAccount();
  return useQuery({ queryKey: ["orders", id, number], queryFn: ({ signal }) => api<{ order: Order }>(`/me/orders/${number}`, { signal }), select: (d) => d.order, enabled: id !== undefined, staleTime: 0 });
}

/** Asked every 10 seconds, and only while a rider is on the way and the page is open. */
export function useTracking(number: string, on: boolean) {
  const id = useAccount();
  return useQuery({
    queryKey: ["tracking", id, number],
    queryFn: ({ signal }) => api<{ tracking: Tracking }>(`/me/orders/${number}/tracking`, { signal }),
    select: (d) => d.tracking,
    enabled: on && id !== undefined,
    staleTime: 0,
    refetchInterval: (q) => (q.state.data?.tracking.live ? 10_000 : false),
  });
}

export function useInvoice(number: string) {
  const id = useAccount();
  return useQuery({ queryKey: ["invoice", id, number], queryFn: ({ signal }) => api<InvoiceAnswer>(`/me/orders/${number}/invoice`, { signal }), enabled: id !== undefined });
}

export function useTickets() {
  const id = useAccount();
  return useQuery({ queryKey: ["tickets", id], queryFn: ({ signal }) => api<{ tickets: Ticket[] }>("/me/tickets", { signal }), select: (d) => d.tickets, enabled: id !== undefined, staleTime: 0 });
}

export const useHelp = () => useQuery({ queryKey: ["help"], queryFn: ({ signal }) => api<{ help: Help }>("/help", { signal }), select: (d) => d.help, staleTime: 60 * 60_000 });
export const refreshTickets = () => queryClient.invalidateQueries({ queryKey: ["tickets"] });
