// BullMQ producer: hands submissions to the broker.
import { QUEUE_NAME, type SubmitImageJob } from "@twr/shared";
import { Queue } from "bullmq";

const READY_TIMEOUT_MS = 5000;

export interface ReportQueue {
  enqueue(job: SubmitImageJob): Promise<void>;
  close(): Promise<void>;
}

export function createReportQueue(redisUrl: string): ReportQueue {
  const queue = new Queue(QUEUE_NAME, {
    // Fail fast when Redis is down instead of buffering, so the steward gets an error.
    connection: { url: redisUrl, enableOfflineQueue: false, maxRetriesPerRequest: 1 },
    defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 1000 } },
  });
  queue.on("error", (err) => console.error("Queue error:", err.message));

  async function waitUntilReady(): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Redis is not available")), READY_TIMEOUT_MS);
    });
    try {
      await Promise.race([queue.waitUntilReady(), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async enqueue(job) {
      // Only the wait is time-limited: if it times out, add() never runs, so no job appears later.
      await waitUntilReady();
      await queue.add(QUEUE_NAME, job, { jobId: job.reportId });
    },
    close: () => queue.close(),
  };
}
