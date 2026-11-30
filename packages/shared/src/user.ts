// The user attached to a request. Auth is stubbed in this slice: the API always uses STUB_STEWARD.
import { z } from "zod";

export const User = z.object({
  id: z.string(),
  name: z.string(),
  role: z.literal("steward"),
});
export type User = z.infer<typeof User>;

export const STUB_STEWARD: User = { id: "u-steward-1", name: "Sample Steward", role: "steward" };
