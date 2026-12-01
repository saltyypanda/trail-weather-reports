// API service entry point (port 3000). Everything from the web UI goes through here.
import { createApp } from "./app.js";
import { createDataServerClient } from "./lib/dataServerClient.js";
import { createReportQueue } from "./lib/queue.js";

const PORT = 3000;

const queue = createReportQueue(process.env.REDIS_URL ?? "redis://localhost:6379");
const dataServer = createDataServerClient(process.env.DATA_SERVER_URL ?? "http://localhost:3003");
// sync is the default: it is the other team's design. async is our recommendation, used to compare.
const mode = process.env.PIPELINE_MODE === "async" ? "async" : "sync";
const syncTimeoutMs = Number(process.env.SYNC_TIMEOUT_MS) || 120_000;
const server = createApp({ dataServer, queue, uploadDir: "./tmp/uploads", mode, syncTimeoutMs }).listen(PORT, () => {
  console.log(`API listening on port ${PORT} (PIPELINE_MODE=${mode})`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close();
    // Closing can wait on an unreachable Redis, so don't let it block shutdown.
    setTimeout(() => process.exit(0), 2000).unref();
    void queue.close().finally(() => process.exit(0));
  });
}
