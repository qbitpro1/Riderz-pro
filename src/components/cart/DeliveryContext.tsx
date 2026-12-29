"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_DELIVERY, type DeliveryRule } from "@/lib/store/shipping";

type Value = { rule: DeliveryRule; /** The cart check brought today's rule. */ update: (r: DeliveryRule) => void };
const Delivery = createContext<Value>({ rule: DEFAULT_DELIVERY, update: () => {} });

/**
 * The delivery charge for client components. The root layout sets it; a page left open while the owner
 * changes it gets the new one with the next cart check, so its total stays the total of the order.
 */
export function DeliveryProvider({ rule, children }: { rule: DeliveryRule; children: ReactNode }) {
  // Kept only until the layout is rendered again: `rule` is then newer.
  const [fresh, setFresh] = useState<{ after: DeliveryRule; rule: DeliveryRule } | null>(null);
  const update = useCallback((r: DeliveryRule) => setFresh({ after: rule, rule: r }), [rule]);
  const now = fresh?.after === rule ? fresh.rule : rule;
  const value = useMemo(() => ({ rule: now, update }), [now, update]);
  return <Delivery.Provider value={value}>{children}</Delivery.Provider>;
}

export const useDelivery = (): DeliveryRule => useContext(Delivery).rule;
export const useDeliveryUpdate = () => useContext(Delivery).update;
