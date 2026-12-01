// Payloads passed through the BullMQ queue from the API to the broker
// (their queueOperation(submitImage, image) / runOperation(...) calls).
import { z } from "zod";

export const QUEUE_NAME = "submit-image";

// Where the image comes from. Exactly one is set:
//   imagePath  - steward upload. The API saved it to the shared uploads volume; the broker reads it
//                and stores the original in object storage (S3 / S3Mock).
//   dmFileName - "import from DM". The image is already in the RIT DM repository. The broker reads
//                it with docRepo.download() and stores a copy in object storage too.
export const SubmitImageJob = z
  .object({
    reportId: z.string(),
    imagePath: z.string().optional(),
    dmFileName: z.string().optional(),
    // Uploads: checked by the API. DM imports: from the file extension; the broker re-checks the bytes.
    mimeType: z.enum(["image/png", "image/jpeg"]),
    trailId: z.string(),
    location: z.string(),
    stewardId: z.string(),
    comments: z.string().optional(),
    // When the API received the request: start of the QA clock. If missing, the broker uses the
    // time the job was queued.
    submittedAt: z.string().datetime().optional(),
  })
  .refine((j) => Boolean(j.imagePath) !== Boolean(j.dmFileName), {
    message: "Set exactly one of imagePath or dmFileName",
  });
export type SubmitImageJob = z.infer<typeof SubmitImageJob>;

// What a finished job returns. In PIPELINE_MODE=sync the API waits for this before answering 201.
export const PipelineResult = z.object({
  reportId: z.string(),
  status: z.string(),
  processedMs: z.number().nonnegative(),
});
export type PipelineResult = z.infer<typeof PipelineResult>;
