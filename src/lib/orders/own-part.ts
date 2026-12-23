/**
 * Riderzpro's own part of an order, as its sellers' parts are described: which step it is at, and what may
 * happen next. Client-safe; the server applies it in orders.ts (moveOwnPart).
 */
import { z } from "@/lib/zod";
import type { VendorOrderStatus } from "@/lib/vendor/types";

export type OwnPart = {
  shippedAt: string | null;
  courier: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  deliveredAt: string | null;
  returnedAt: string | null;
  returnReason: string | null;
};

export type OrderState = "placed" | "confirmed" | "completed" | "cancelled";
type Moves = { shippedAt: unknown; deliveredAt: unknown; returnedAt: unknown };

/** A completed order was delivered, also one from before deliveries had a date of their own. */
export function ownPartStatus(order: OrderState, p: Moves): Extract<VendorOrderStatus, "new" | "accepted" | "shipped" | "delivered" | "returned" | "cancelled"> {
  if (order === "cancelled") return "cancelled";
  if (p.returnedAt) return "returned";
  if (p.deliveredAt || order === "completed") return "delivered";
  if (p.shippedAt) return "shipped";
  return order === "confirmed" ? "accepted" : "new";
}

const text = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer`).optional().transform((v) => v || null);
const link = z
  .string()
  .trim()
  .max(500, "That link is too long")
  .optional()
  .transform((v) => v || null)
  .refine((v) => {
    if (v === null) return true;
    try {
      return ["https:", "http:"].includes(new URL(v).protocol);
    } catch {
      return false;
    }
  }, "Paste the whole link, starting with https://");

/** Courier, number and link are each optional: not every parcel goes with a courier. */
export const ownPartMoveSchema = z.discriminatedUnion("to", [
  z.object({ to: z.literal("shipped"), courier: text(60), trackingNumber: text(60), trackingUrl: link }),
  z.object({ to: z.literal("delivered") }),
  z.object({ to: z.literal("returned"), reason: z.string().trim().min(3, "Say why it came back").max(300) }),
]);
export type OwnPartMove = z.output<typeof ownPartMoveSchema>;
