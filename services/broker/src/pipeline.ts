// runImagePipeline(job): one step at a time, each updating status and appending a timed audit entry.
//   1. store      -> read the upload (imagePath) or docRepo.download(dmFileName),
//                    check it is a PNG/JPEG, storage.put("originals/<reportId>.<ext>")   status: stored
//   2. prepare    -> shrink to a <= OCR_MAX_EDGE px JPEG (prepare.ts); OCR is far slower on big images
//   3. ocr        -> ocr.extractText(small JPEG)                status: ocr_done   | failed_ocr
//   4. parser     -> parser.readForm(ocrText)                   status: parsed     | failed_parse (ocrText kept)
//   5. normalize  -> POST normalizer /api/NormalizeJson         422 -> failed_parse (ocrText kept)
//   6. save       -> POST data-server /api/SaveData             status: awaiting_validation | failed_internal
// Every audit entry carries durationMs, and the final update carries timings.processedMs
// (submit -> finished), which is what the performance QA scenario measures.
// Retryable errors are rethrown so BullMQ retries the job; on the last attempt, or for errors that
// can't succeed on retry, the report gets its failed_* status and the job completes.
// Normalized fields are written only by step 5, so a failure never leaves partial structured data.
import { readFile, rm } from "node:fs/promises";
import { sniffImageType, type DocRepoClient, type ObjectStore, type OcrClient, type ParserClient } from "@twr/rit-clients";
import type { DataServerClient, NormalizerClient } from "./clients.js";
import { BadImageError, classify } from "./errors.js";
import { prepareForOcr } from "./prepare.js";
import type {
  AuditEntry, NormalizedFields, PipelineResult, RawOutputs, ReportStatus, SubmitImageJob,
} from "@twr/shared";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export interface PipelineDeps {
  ocr: OcrClient;
  parser: ParserClient;
  docRepo: DocRepoClient;
  storage: ObjectStore;
  normalizer: NormalizerClient;
  dataServer: DataServerClient;
}

export interface PipelineContext {
  mode: "sync" | "async";         // PIPELINE_MODE, recorded in timings
  isFinalAttempt: boolean;        // no BullMQ retries left
  queuedAt?: number;              // job timestamp (ms); used when the job has no submittedAt
  now?: () => number;             // injectable clock for tests
  ocrMaxEdge?: number;            // OCR_MAX_EDGE: longest side (px) of the JPEG sent to OCR
}

const EXT = { "image/png": "png", "image/jpeg": "jpg" } as const;

export async function runImagePipeline(
  job: SubmitImageJob, deps: PipelineDeps, ctx: PipelineContext,
): Promise<PipelineResult> {
  const now = ctx.now ?? Date.now;
  const startedAt = job.submittedAt ? Date.parse(job.submittedAt) : ctx.queuedAt ?? now();
  const elapsed = () => Math.max(0, now() - startedAt);
  let current: ReportStatus = "received";

  /** Runs one step, timing it and recording the outcome on the report. */
  async function step<T>(
    name: string,
    work: () => Promise<T>,
    done: (result: T) => { status: ReportStatus; raw?: Partial<RawOutputs>; detail?: string },
  ): Promise<T> {
    const t0 = now();
    const result = await work(); // errors handled by the caller below
    const { status, raw, detail } = done(result);
    await deps.dataServer.updateStatus(job.reportId, {
      status, raw, audit: entry(name, "ok", now() - t0, detail),
    });
    current = status;
    return result;
  }

  function entry(name: string, outcome: AuditEntry["outcome"], durationMs: number, detail?: string): AuditEntry {
    return { at: new Date(now()).toISOString(), step: name, outcome, durationMs: Math.max(0, durationMs), detail };
  }

  let stepName = "store";
  let stepStart = now();
  const begin = (name: string) => { stepName = name; stepStart = now(); };

  try {
    // 1. Load the original and keep a copy in object storage.
    begin("store");
    const { image, key } = await step("store", async () => {
      const image = job.dmFileName ? await deps.docRepo.download(job.dmFileName) : await loadUpload(job, deps);
      const type = sniffImageType(image);
      if (!type) throw new BadImageError("file is not a PNG or JPEG image");
      if (image.length > MAX_IMAGE_BYTES) throw new BadImageError(`image is larger than ${MAX_IMAGE_BYTES} bytes`);
      const key = `originals/${job.reportId}.${EXT[type]}`;
      await deps.storage.put(key, image, type);
      return { image, key };
    }, ({ key }) => ({
      status: "stored",
      raw: { storageKey: key, ...(job.dmFileName ? { dmFileName: job.dmFileName } : {}) },
      detail: job.dmFileName ? `imported ${job.dmFileName} from RIT DM` : "steward upload",
    }));
    if (job.imagePath) await rm(job.imagePath, { force: true }).catch(() => {}); // original is safe in storage

    // 2. Shrink to a small JPEG for OCR (the original in storage is untouched)
    begin("prepare");
    const prepared = await step("prepare", () => prepareForOcr(image, ctx.ocrMaxEdge),
      (p) => ({ status: "stored", detail: p.detail }));

    // 3. OCR
    begin("ocr");
    const fileName = `${job.reportId}.jpg`;
    const ocrText = await step("ocr", () => deps.ocr.extractText(prepared.data, fileName),
      (text) => ({ status: "ocr_done", raw: { ocrText: text } }));

    // 3. Parser
    begin("parser");
    const parserFields = await step("parser", () => deps.parser.readForm(ocrText, fileName),
      (fields) => ({ status: "parsed", raw: { parserFields: fields }, detail: `${fields.length} fields` }));

    // 4. Normalize (no status of its own; recorded on the save entry)
    begin("normalize");
    const normalizeStart = now();
    const fields: NormalizedFields = await deps.normalizer.normalize(parserFields);
    const normalizeMs = now() - normalizeStart;

    // 5. Save: SaveData takes the complete report, so read what's stored and add to it.
    begin("save");
    const saveStart = now();
    const stored = await deps.dataServer.getReport(job.reportId);
    const processedMs = elapsed();
    await deps.dataServer.saveData({
      ...stored,
      ...fields,
      comments: stored.comments ?? fields.comments, // the steward's form comment wins over log notes
      status: "awaiting_validation",
      audit: [
        ...stored.audit,
        entry("save", "ok", normalizeMs + (now() - saveStart), `normalize ${Math.round(normalizeMs)} ms`),
      ],
      timings: { ...stored.timings, mode: ctx.mode, processedMs },
    });
    return { reportId: job.reportId, status: "awaiting_validation", processedMs };
  } catch (err) {
    const { status, retryable } = classify(err);
    const message = err instanceof Error ? err.message : String(err);
    const durationMs = now() - stepStart;

    if (retryable && !ctx.isFinalAttempt) {
      // Leave the status where it is, note the retry, and let BullMQ run the job again.
      await deps.dataServer.updateStatus(job.reportId, {
        status: current, audit: entry(stepName, "retry", durationMs, message),
      }).catch(() => {});
      throw err;
    }

    const processedMs = elapsed();
    await deps.dataServer.updateStatus(job.reportId, {
      status,
      audit: entry(stepName, "error", durationMs, message),
      timings: { mode: ctx.mode, processedMs },
    });
    return { reportId: job.reportId, status, processedMs };
  }
}

/** Reads the uploaded file; on a retry after it was already moved to storage, read it back from there. */
async function loadUpload(job: SubmitImageJob, deps: PipelineDeps): Promise<Buffer> {
  try {
    return await readFile(job.imagePath!);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    for (const ext of Object.values(EXT)) {
      try { return await deps.storage.get(`originals/${job.reportId}.${ext}`); } catch { /* try next */ }
    }
    throw new BadImageError("uploaded file is missing");
  }
}
