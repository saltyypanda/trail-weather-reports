// BullMQ producer: hands submissions to the broker.
// In PIPELINE_MODE=sync the API also waits for the broker to finish a job (their sequence diagram:
// 201 only after the whole pipeline), which is what the performance QA scenario compares against.
import { PipelineResult, QUEUE_NAME, type SubmitImageJob } from "@twr/shared";
import { Job, Queue, QueueEvents } from "bullmq";

const READY_TIMEOUT_MS = 5000;

export interface ReportQueue {
  enqueue(job: SubmitImageJob): Promise<void>;
  /** Resolves with the broker's result once the job finishes; rejects after timeoutMs. */
  waitForResult(reportId: string, timeoutMs: number): Promise<PipelineResult>;
  close(): Promise<void>;
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function createReportQueue(redisUrl: string): ReportQueue {
  const queue = new Queue(QUEUE_NAME, {
    // Fail fast when Redis is down instead of buffering, so the steward gets an error.
    connection: { url: redisUrl, enableOfflineQueue: false, maxRetriesPerRequest: 1 },
    defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 1000 } },
  });
  queue.on("error", (err) => console.error("Queue error:", err.message));

  // Only needed in sync mode, so it's created on first use.
  let events: QueueEvents | undefined;
  async function queueEvents(): Promise<QueueEvents> {
    if (!events) {
      events = new QueueEvents(QUEUE_NAME, { connection: { url: redisUrl } });
      events.on("error", (err) => console.error("Queue events error:", err.message));
    }
    await withTimeout(events.waitUntilReady(), READY_TIMEOUT_MS, "Redis is not available");
    return events;
  }

  return {
    async enqueue(job) {
      // Only the wait is time-limited: if it times out, add() never runs, so no job appears later.
      await withTimeout(queue.waitUntilReady(), READY_TIMEOUT_MS, "Redis is not available");
      await queue.add(QUEUE_NAME, job, { jobId: job.reportId });
    },
    async waitForResult(reportId, timeoutMs) {
      const ev = await queueEvents();
      const job = await Job.fromId(queue, reportId);
      if (!job) throw new Error(`job ${reportId} not found`);
      // waitUntilFinished also handles a job that finished before we started waiting.
      return PipelineResult.parse(await job.waitUntilFinished(ev, timeoutMs));
    },
    async close() {
      await Promise.all([queue.close(), events?.close()]);
    },
  };
}
