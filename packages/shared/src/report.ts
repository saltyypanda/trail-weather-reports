// Canonical TrailReport: the single normalized JSON format every source must end up in
// (their "all data stored in the same format" requirement). Produced by the normalizer,
// persisted by the data server, read by the web app.
// The normalized fields are optional: they are absent until the pipeline succeeds, and stay absent
// on any failed_* status (no partial structured data).
import { z } from "zod";
import { ReportStatus } from "./status.js";

export const AuditEntry = z.object({
  at: z.string().datetime(),
  step: z.string(),                       // "storage", "dm.download", "ocr", "parser", "normalize", "save"
  outcome: z.enum(["ok", "error", "retry"]),
  detail: z.string().optional(),
  durationMs: z.number().nonnegative().optional(), // how long this step took (QA measurement)
});

// Timing for the performance QA scenario.
//   mode         - PIPELINE_MODE the run used: sync (their 201-after-pipeline design) or async (queue + 202)
//   confirmedMs  - submit -> steward got a response. Measured client-side by scripts/measure-qa.ts.
//   processedMs  - submit -> status reached awaiting_validation (or a failed_* status). Written by the broker.
// Per-step durations are on the audit entries (durationMs).
export const ReportTimings = z.object({
  mode: z.enum(["sync", "async"]),
  confirmedMs: z.number().nonnegative().optional(),
  processedMs: z.number().nonnegative().optional(),
});

// The fields the normalizer produces from parser output.
export const NormalizedFields = z.object({
  observedAt: z.string().optional(),
  weather: z.object({
    temperature: z.string().optional(),
    conditions: z.string().optional(),
    wind: z.string().optional(),
    precipitation: z.string().optional(),
  }).optional(),
  hazards: z.array(z.string()).optional(),
  trailCondition: z.string().optional(),
  comments: z.string().optional(),        // from "Notes:" on the log; the steward's form comment wins
});

export const RawOutputs = z.object({
  storageKey: z.string().optional(),      // object-storage key of the original image (S3 / S3Mock)
  dmFileName: z.string().optional(),      // set when the report was imported from the RIT DM repository
  ocrText: z.string().optional(),
  parserFields: z.array(z.object({ fieldName: z.string(), fieldValue: z.string() })).optional(),
});

export const TrailReport = NormalizedFields.extend({
  id: z.string(),
  trailId: z.string(),
  location: z.string(),
  source: z.literal("image"),             // slice only implements image submissions
  stewardId: z.string(),
  submittedAt: z.string().datetime(),
  comments: z.string().optional(),
  status: ReportStatus,
  raw: RawOutputs,
  audit: z.array(AuditEntry),
  timings: ReportTimings.optional(),
});
export type TrailReport = z.infer<typeof TrailReport>;
export type AuditEntry = z.infer<typeof AuditEntry>;
export type ReportTimings = z.infer<typeof ReportTimings>;
export type NormalizedFields = z.infer<typeof NormalizedFields>;
export type RawOutputs = z.infer<typeof RawOutputs>;
