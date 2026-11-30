// Request/response bodies for the internal HTTP calls the broker makes.
// The normalizer and data-server owners implement these endpoints; the broker calls them.
import { z } from "zod";
import { ReportStatus } from "./status.js";
import { AuditEntry, NormalizedFields, RawOutputs, ReportTimings, TrailReport } from "./report.js";

// POST normalizer /api/NormalizeJson
//   200 -> NormalizeResponse
//   422 -> no recognized trail fields (the broker records failed_parse)
export const NormalizeRequest = z.object({
  parserFields: z.array(z.object({ fieldName: z.string(), fieldValue: z.string() })),
});
export const NormalizeResponse = NormalizedFields;

// PATCH data-server /api/reports/:id/status
// Moves the report to `status`, appends the one `audit` entry to the report's audit list, and
// merges `raw` and `timings` into what is already stored. (The API uses the same call.)
export const StatusUpdate = z.object({
  status: ReportStatus,
  audit: AuditEntry,
  raw: RawOutputs.partial().optional(),
  timings: ReportTimings.partial().optional(),
});

// POST data-server /api/SaveData
// The complete, final report with status awaiting_validation (their SaveData call). The broker
// reads the stored report, adds the normalized fields, the final audit entry and the timings,
// and sends the whole thing. This is the only call that writes normalized fields, so failures
// never leave partial data.
export const SaveDataRequest = TrailReport;

export type NormalizeRequest = z.infer<typeof NormalizeRequest>;
export type NormalizeResponse = z.infer<typeof NormalizeResponse>;
export type StatusUpdate = z.infer<typeof StatusUpdate>;
export type SaveDataRequest = z.infer<typeof SaveDataRequest>;
