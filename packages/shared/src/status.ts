// Report lifecycle states. The broker advances a report through these after each pipeline step.
// Failure states map to the other team's SAAM scenarios:
//   failed_ocr      -> "PNG OCR Fails"
//   failed_parse    -> "Text Parser Fails"
//   failed_internal -> "Internal Server Error"
import { z } from "zod";

export const ReportStatus = z.enum([
  "received",            // API accepted upload, record created
  "stored",              // original image is in object storage (S3 / S3Mock) and loaded by the broker
  "ocr_done",            // RIT OCR returned text
  "parsed",              // RIT Parser returned fields
  "awaiting_validation", // normalized + saved; shown to the steward only, not published
  "failed_ocr",
  "failed_parse",
  "failed_internal",
]);
export type ReportStatus = z.infer<typeof ReportStatus>;
