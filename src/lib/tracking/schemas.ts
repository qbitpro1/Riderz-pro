import { z } from "@/lib/zod";
import { MAX_ACCURACY_M } from "./geo";

/** Positions as the API accepts them. */

export const latSchema = z.number().finite().min(-90).max(90);
export const lngSchema = z.number().finite().min(-180).max(180);

/** One position from the rider's phone, applied to each of their live jobs listed. */
export const pingSchema = z.object({
  jobIds: z.array(z.string().regex(/^job_[A-Za-z0-9_-]{10,40}$/)).min(1).max(5),
  lat: latSchema,
  lng: lngSchema,
  accuracy: z.number().finite().min(0).max(MAX_ACCURACY_M, "Location is not precise enough"),
  heading: z.number().finite().min(0).max(360).nullable().optional(),
  speed: z.number().finite().min(0).max(100).nullable().optional(), // metres per second, as the browser gives it
  ageMs: z.number().int().min(0).max(120_000).default(0), // how old the fix is
});
export type PingInput = z.infer<typeof pingSchema>;

export const pointSchema = z.object({ lat: latSchema, lng: lngSchema });
