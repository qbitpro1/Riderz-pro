import { z } from "@/lib/zod";

/** A question to the assistant, as the API accepts it. */
export const assistantRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(4000),
        /** Ids of products the assistant showed with this reply. */
        products: z.array(z.string().max(200)).max(8).optional(),
      }),
    )
    .min(1)
    .max(40),
  /** The shopper's saved car (garage) or the car picked on the store screen: a model slug. */
  car: z.string().regex(/^[a-z0-9-]{1,80}$/).optional(),
});
export type AssistantRequest = z.infer<typeof assistantRequestSchema>;
