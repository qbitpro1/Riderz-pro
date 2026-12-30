import { mobileSchema } from "@/lib/vendor/validators";
import { z } from "@/lib/zod";
import { indiaDay, OLDEST_YEARS, PRODUCTS, SHOPS, type ProductKind, type Shop } from "./types";

const line = (min: number, max: number, missing: string) => z.string().trim().min(min, missing).max(max, `Use ${max} characters or fewer`);
const optional = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer`).optional().transform((v) => v || null);

/** A real day as YYYY-MM-DD: 30 February is refused. */
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

/** What POST /api/warranty takes, checked in the browser too. */
export const registrationSchema = z
  .object({
    name: line(2, 80, "Enter your name"),
    mobile: mobileSchema,
    product: z.enum(PRODUCTS.map((p) => p.value) as [ProductKind, ...ProductKind[]], { error: "Choose what you bought" }),
    productName: optional(120),
    vehicle: line(2, 80, "Enter your car or bike model"),
    boughtFrom: z.enum(SHOPS.map((s) => s.value) as [Shop, ...Shop[]], { error: "Choose where you bought it" }),
    orderRef: optional(40),
    boughtOn: z
      .string()
      .refine(isDay, "Enter the date you bought it")
      .refine((v) => !isDay(v) || v <= indiaDay(), "This date is in the future")
      .refine((v) => !isDay(v) || v >= indiaDay(new Date(), OLDEST_YEARS), `We can register purchases from the last ${OLDEST_YEARS} years`),
    terms: z.literal(true, { error: "Agree to the terms and conditions to register" }),
    offers: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.product === "other" && !v.productName) ctx.addIssue({ code: "custom", path: ["productName"], message: "Tell us what you bought" });
  })
  // The product's name is only asked for "something else".
  .transform((v) => (v.product === "other" ? v : { ...v, productName: null }));
export type RegistrationInput = z.output<typeof registrationSchema>;
