// Broker entry point: starts a BullMQ Worker on QUEUE_NAME and runs pipeline.ts for each job.
// This is the "Broker" box in their architecture: it decides which services a submission goes to.
import { Worker } from "bullmq";
import { QUEUE_NAME } from "@twr/shared";
import { createObjectStore, createRitClients, loadRitConfig, loadStorageConfig } from "@twr/rit-clients";
import { createDataServerClient, createNormalizerClient } from "./clients.js";
import { runImagePipeline } from "./pipeline.js";
import { DEFAULT_OCR_MAX_EDGE } from "./prepare.js";
import { SubmitImageJob, type PipelineResult } from "@twr/shared";

const env = process.env;
const redisUrl = env.REDIS_URL || "redis://localhost:6379";
const mode = env.PIPELINE_MODE === "sync" ? "sync" : "async"; // async by default
// Jobs processed at once. Default 1: their design shows a single broker consuming the queue.
// Raise it to try the "multiple broker workers" recommendation (OCR takes ~12 s per report).
const concurrency = Math.max(1, Number(env.BROKER_CONCURRENCY) || 1);
// Longest side of the JPEG sent to OCR (see prepare.ts).
const ocrMaxEdge = Number(env.OCR_MAX_EDGE) || DEFAULT_OCR_MAX_EDGE;

const ritCfg = loadRitConfig();
const storageCfg = loadStorageConfig();
const deps = {
  ...createRitClients(ritCfg),
  storage: createObjectStore(storageCfg),
  normalizer: createNormalizerClient(env.NORMALIZER_URL || "http://localhost:3002"),
  dataServer: createDataServerClient(env.DATA_SERVER_URL || "http://localhost:3003"),
};

const worker = new Worker<SubmitImageJob, PipelineResult>(
  QUEUE_NAME,
  async (job) => {
    const data = SubmitImageJob.parse(job.data);
    const isFinalAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    const result = await runImagePipeline(data, deps, { mode, isFinalAttempt, queuedAt: job.timestamp, ocrMaxEdge });
    console.log(`report ${result.reportId}: ${result.status} in ${Math.round(result.processedMs)} ms`);
    return result;
  },
  { connection: { url: redisUrl, maxRetriesPerRequest: null }, concurrency },
);

worker.on("failed", (job, err) => console.warn(`job ${job?.id} attempt failed: ${err.message}`));
worker.on("error", (err) => console.error("worker error:", err.message));
console.log(
  `broker listening on "${QUEUE_NAME}" (RIT_MODE=${ritCfg.mode}, STORAGE_MODE=${storageCfg.mode}, ` +
  `PIPELINE_MODE=${mode}, concurrency=${concurrency})`,
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await worker.close();
    process.exit(0);
  });
}
