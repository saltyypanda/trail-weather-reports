// Payloads passed through the BullMQ queue from the API to the broker
// (their queueOperation(submitImage, image) / runOperation(...) calls).
import { z } from "zod";

export const QUEUE_NAME = "submit-image";

export const SubmitImageJob = z.object({
  reportId: z.string(),
  imagePath: z.string(),        // temp file shared between api and broker (docker volume)
  mimeType: z.enum(["image/png", "image/jpeg"]), // HEIC already converted by the API
  trailId: z.string(),
  location: z.string(),
  stewardId: z.string(),
  comments: z.string().optional(),
});
export type SubmitImageJob = z.infer<typeof SubmitImageJob>;
