// Pipeline tests with fake RIT clients and in-memory normalizer / data server.
import { mkdtemp, writeFile, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  MemoryObjectStore, RitServiceError, createRitClients, loadRitConfig, type ServiceName,
} from "@twr/rit-clients";
import { TrailReport, type SaveDataRequest, type StatusUpdate, type SubmitImageJob } from "@twr/shared";
import { NoRecognizedFieldsError, type DataServerClient, type NormalizerClient } from "./clients.js";
import { runImagePipeline, type PipelineDeps } from "./pipeline.js";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/** Behaves like the real data server: one stored report that status updates are applied to. */
class RecordingDataServer implements DataServerClient {
  updates: StatusUpdate[] = [];
  saved?: SaveDataRequest;
  report: TrailReport = {
    id: "r1", trailId: "whiteface-main", location: "Summit", source: "image", stewardId: "u-steward-1",
    submittedAt: new Date().toISOString(), comments: "from the form", status: "received", raw: {},
    audit: [{ at: new Date().toISOString(), step: "received", outcome: "ok" }],
    timings: { mode: "async", confirmedMs: 40 },
  };
  async getReport(id: string) { return { ...this.report, id }; }
  async updateStatus(_id: string, update: StatusUpdate) {
    this.updates.push(update);
    this.report = {
      ...this.report, status: update.status, raw: { ...this.report.raw, ...update.raw },
      audit: [...this.report.audit, update.audit],
    };
  }
  async saveData(report: SaveDataRequest) { this.saved = TrailReport.parse(report); }
  get statuses() { return this.updates.map((u) => u.status); }
}

const workingNormalizer: NormalizerClient = {
  async normalize(fields) {
    const temp = fields.find((f) => f.fieldName === "Temp");
    if (!temp) throw new NoRecognizedFieldsError();
    return { weather: { temperature: temp.fieldValue.trim() } };
  },
};

function setup(opts: { fail?: ServiceName; normalizer?: NormalizerClient } = {}) {
  const rit = createRitClients(loadRitConfig({ RIT_MODE: "fake", FAKE_FAIL: opts.fail }));
  const storage = new MemoryObjectStore(opts.fail);
  const dataServer = new RecordingDataServer();
  const deps: PipelineDeps = { ...rit, storage, dataServer, normalizer: opts.normalizer ?? workingNormalizer };
  return { deps, storage, dataServer };
}

async function uploadJob(contents: Buffer = PNG): Promise<SubmitImageJob> {
  const dir = await mkdtemp(path.join(tmpdir(), "broker-test-"));
  const imagePath = path.join(dir, "r1.png");
  await writeFile(imagePath, contents);
  return {
    reportId: "r1", imagePath, mimeType: "image/png", trailId: "whiteface-main", location: "Summit",
    stewardId: "u-steward-1", submittedAt: new Date(Date.now() - 50).toISOString(),
  };
}

const ctx = { mode: "async" as const, isFinalAttempt: true };

describe("runImagePipeline", () => {
  it("happy path: stores the original, runs OCR and parser, saves as awaiting_validation", async () => {
    const { deps, storage, dataServer } = setup();
    const job = await uploadJob();
    const result = await runImagePipeline(job, deps, ctx);

    expect(result.status).toBe("awaiting_validation");
    expect(dataServer.statuses).toEqual(["stored", "stored", "ocr_done", "parsed"]);
    expect(storage.objects.has("originals/r1.png")).toBe(true);
    expect(dataServer.updates[0].raw?.storageKey).toBe("originals/r1.png");
    // SaveData gets the complete report: earlier audit entries, raw outputs and the API's timing kept
    const saved = dataServer.saved!;
    expect(saved.status).toBe("awaiting_validation");
    expect(saved.weather?.temperature).toBe("28 F");
    expect(saved.comments).toBe("from the form");
    expect(saved.raw.ocrText).toContain("Whiteface");
    expect(saved.audit.map((a) => a.step)).toEqual(["received", "store", "prepare", "ocr", "parser", "save"]);
    // Timing for the QA scenario
    expect(saved.timings).toMatchObject({ mode: "async", confirmedMs: 40 });
    expect(saved.timings?.processedMs).toBe(result.processedMs);
    expect(result.processedMs).toBeGreaterThanOrEqual(50);
    for (const u of dataServer.updates) expect(u.audit.durationMs).toBeTypeOf("number");
    // Temp upload removed once the original is in storage
    await expect(access(job.imagePath!)).rejects.toThrow();
  });

  it("shrinks a large photo to a small JPEG for OCR and keeps the original as uploaded", async () => {
    const big = await sharp({ create: { width: 3000, height: 4000, channels: 3, background: "#ddd" } }).png().toBuffer();
    const { deps, storage, dataServer } = setup();
    let sentToOcr: Buffer | undefined;
    deps.ocr = { extractText: async (image) => { sentToOcr = image; return "Temp: 28 F"; } };
    const result = await runImagePipeline(await uploadJob(big), deps, ctx);

    expect(result.status).toBe("awaiting_validation");
    const meta = await sharp(sentToOcr!).metadata();
    expect(meta.format).toBe("jpeg");
    expect([meta.width, meta.height]).toEqual([1050, 1400]);
    expect(storage.objects.get("originals/r1.png")?.equals(big)).toBe(true);
    expect(dataServer.updates.find((u) => u.audit.step === "prepare")?.audit.detail)
      .toMatch(/^3000x4000 .* -> 1050x1400 JPEG/);
  });

  it("imports from RIT DM and records the DM file name", async () => {
    const { deps, dataServer } = setup();
    const result = await runImagePipeline({
      reportId: "r2", dmFileName: "Application_L_Page_002.png", mimeType: "image/png",
      trailId: "t", location: "l", stewardId: "s",
    }, deps, ctx);
    expect(result.status).toBe("awaiting_validation");
    expect(dataServer.updates[0].raw).toMatchObject({
      dmFileName: "Application_L_Page_002.png", storageKey: "originals/r2.png",
    });
  });

  it("FAKE_FAIL=ocr -> failed_ocr, no normalized data saved", async () => {
    const { deps, dataServer } = setup({ fail: "ocr" });
    const result = await runImagePipeline(await uploadJob(), deps, ctx);
    expect(result.status).toBe("failed_ocr");
    expect(dataServer.statuses).toEqual(["stored", "stored", "failed_ocr"]);
    expect(dataServer.saved).toBeUndefined();
    expect(dataServer.updates.at(-1)?.audit).toMatchObject({ step: "ocr", outcome: "error" });
  });

  it("FAKE_FAIL=parser -> failed_parse, OCR text kept", async () => {
    const { deps, dataServer } = setup({ fail: "parser" });
    const result = await runImagePipeline(await uploadJob(), deps, ctx);
    expect(result.status).toBe("failed_parse");
    expect(dataServer.updates.find((u) => u.status === "ocr_done")?.raw?.ocrText).toContain("Whiteface");
    expect(dataServer.saved).toBeUndefined();
  });

  it("no recognized fields -> failed_parse", async () => {
    const none: NormalizerClient = { normalize: async () => { throw new NoRecognizedFieldsError(); } };
    const { deps, dataServer } = setup({ normalizer: none });
    const result = await runImagePipeline(await uploadJob(), deps, ctx);
    expect(result.status).toBe("failed_parse");
    expect(dataServer.updates.at(-1)?.audit.step).toBe("normalize");
  });

  it("a file that is not an image -> failed_ocr without calling OCR", async () => {
    const { deps, dataServer } = setup();
    const result = await runImagePipeline(await uploadJob(Buffer.from("not an image")), deps, ctx);
    expect(result.status).toBe("failed_ocr");
    expect(dataServer.statuses).toEqual(["failed_ocr"]);
  });

  it("save error -> failed_internal", async () => {
    const { deps, dataServer } = setup();
    dataServer.saveData = async () => { throw new Error("mongo down"); };
    const result = await runImagePipeline(await uploadJob(), deps, ctx);
    expect(result.status).toBe("failed_internal");
  });

  it("retryable error with attempts left -> rethrows for BullMQ, status unchanged", async () => {
    const { deps, dataServer } = setup();
    deps.ocr = { extractText: async () => { throw new RitServiceError("ocr", "HTTP 503", true); } };
    const job = await uploadJob();
    await expect(runImagePipeline(job, deps, { ...ctx, isFinalAttempt: false })).rejects.toThrow("503");
    expect(dataServer.updates.at(-1)).toMatchObject({ status: "stored", audit: { outcome: "retry" } });

    // The retry finds the upload already moved to storage and carries on from there.
    deps.ocr = setup().deps.ocr;
    const result = await runImagePipeline(job, deps, ctx);
    expect(result.status).toBe("awaiting_validation");
  });
});
