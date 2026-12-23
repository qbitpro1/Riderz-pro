import { z } from "@/lib/zod";
import { COUPON_KINDS, normaliseCode } from "./types";

/** What the coupon routes accept. Apart from ./types, so shopper pages don't load zod for a coupon's name. */

export const codeSchema = z
  .string()
  .max(40)
  .transform(normaliseCode)
  .refine((v) => /^[A-Z0-9]{3,20}$/.test(v), "Codes are 3 to 20 letters or numbers");

const optDate = z
  .string()
  .trim()
  .max(40)
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || !Number.isNaN(Date.parse(v)), "Enter a valid date");
const optInt = (max: number) => z.number().int().min(1).max(max).nullable().optional().transform((v) => v ?? null);

export const couponInputSchema = z
  .object({
    code: codeSchema,
    title: z.string().trim().min(3, "Title is required").max(80),
    description: z.string().trim().max(300).optional().transform((v) => v || null),
    kind: z.enum(COUPON_KINDS),
    value: z.number().int().min(0).max(100_000),
    maxDiscount: optInt(100_000),
    minOrder: z.number().int().min(0).max(1_000_000).default(0),
    startsAt: optDate,
    endsAt: optDate,
    usageLimit: optInt(1_000_000),
    perCustomer: z.number().int().min(1).max(100).default(1),
    public: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "percent" && (v.value < 1 || v.value > 90)) ctx.addIssue({ code: "custom", path: ["value"], message: "Use 1 to 90 percent" });
    if (v.kind === "flat" && v.value < 1) ctx.addIssue({ code: "custom", path: ["value"], message: "Enter the rupees off" });
    if (v.startsAt && v.endsAt && Date.parse(v.endsAt) <= Date.parse(v.startsAt)) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "The end must be after the start" });
  });
export type CouponInput = z.output<typeof couponInputSchema>;

export const couponActionSchema = z.object({ action: z.enum(["pause", "resume", "remove", "public", "private"]) });
