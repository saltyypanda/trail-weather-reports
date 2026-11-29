// Canonical TrailReport: the single normalized JSON format every source must end up in
// (their "all data stored in the same format" requirement). Produced by the normalizer,
// persisted by the data server, read by the web app.
import { z } from "zod";
import { ReportStatus } from "./status.js";

export const AuditEntry = z.object({
  at: z.string().datetime(),
  step: z.string(),                       // e.g. "dm.upload", "ocr", "parser", "normalize", "save"
  outcome: z.enum(["ok", "error", "retry"]),
  detail: z.string().optional(),
});

export const TrailReport = z.object({
  id: z.string(),
  trailId: z.string(),
  location: z.string(),
  source: z.literal("image"),             // slice only implements image submissions
  stewardId: z.string(),
  submittedAt: z.string().datetime(),
  observedAt: z.string().optional(),
  weather: z.object({
    temperature: z.string().optional(),
    conditions: z.string().optional(),
    wind: z.string().optional(),
    precipitation: z.string().optional(),
  }),
  hazards: z.array(z.string()),
  trailCondition: z.string().optional(),
  comments: z.string().optional(),
  fieldConfidence: z.record(z.number()),  // per-field 0..1; parser match > OCR fallback
  status: ReportStatus,
  raw: z.object({
    dmFileName: z.string().optional(),    // name of the original in the RIT DM repository
    ocrText: z.string().optional(),
    parserFields: z.array(z.object({ fieldName: z.string(), fieldValue: z.string() })).optional(),
    imageSha256: z.string().optional(),   // used for duplicate detection
  }),
  duplicateOf: z.string().optional(),
  audit: z.array(AuditEntry),
});
export type TrailReport = z.infer<typeof TrailReport>;
export type AuditEntry = z.infer<typeof AuditEntry>;
