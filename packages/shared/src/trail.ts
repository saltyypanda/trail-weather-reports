// Trail reference data (seeded). Stewards pick one when submitting; travelers browse by it.
import { z } from "zod";

export const Trail = z.object({
  id: z.string(),
  name: z.string(),
  region: z.string(),
  locations: z.array(z.string()), // named points along the trail (trailhead, summit, ...)
});
export type Trail = z.infer<typeof Trail>;
