// Report lifecycle states. The broker advances a report through these after each pipeline step.
// Failure states map to the other team's SAAM scenarios:
//   failed_ocr      -> "PNG OCR Fails"
//   failed_parse    -> "Text Parser Fails"
//   failed_internal -> "Internal Server Error"
import { z } from "zod";

export const ReportStatus = z.enum([
  "received",            // API accepted upload, record created
  "stored",              // original image uploaded to RIT DM
  "ocr_done",            // RIT OCR returned text
  "parsed",              // RIT Parser returned fields
  "awaiting_validation", // normalized + saved; shown to travelers as "Unvalidated"
  "validated",           // approved by a data processor (stretch goal)
  "failed_ocr",
  "failed_parse",
  "failed_internal",
]);
export type ReportStatus = z.infer<typeof ReportStatus>;
