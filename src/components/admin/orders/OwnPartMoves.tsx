"use client";

import { useRouter } from "next/navigation";
import { OwnPartActions } from "@/components/orders/OwnPartActions";
import type { OwnPart, ownPartStatus } from "@/lib/orders/own-part";

/** The steps of Riderzpro's own items, on the admin order page. */
export function OwnPartMoves({ orderId, step, own }: { orderId: string; step: ReturnType<typeof ownPartStatus>; own: OwnPart }) {
  const router = useRouter();
  return <OwnPartActions key={step} url={`/api/admin/orders/${encodeURIComponent(orderId)}/own-part`} step={step} own={own} onDone={() => router.refresh()} />;
}
