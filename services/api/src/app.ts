// Builds the Express app. Dependencies are passed in so tests can replace the data server and queue.
import express, { type ErrorRequestHandler } from "express";
import type { DataServerClient } from "./lib/dataServerClient.js";
import { HttpError } from "./lib/httpError.js";
import type { ReportQueue } from "./lib/queue.js";
import { requireAuth } from "./middleware/requireAuth.js";
import { reportsRouter } from "./routes/reports.js";
import { trailsRouter } from "./routes/trails.js";

export interface AppDeps {
  dataServer: DataServerClient;
  queue: Pick<ReportQueue, "enqueue" | "waitForResult">;
  uploadDir: string;
  /**
   * PIPELINE_MODE. sync (default): wait for the whole pipeline, then answer 201 (the other team's design).
   * async: enqueue and answer 202 right away (our recommendation, measured for comparison).
   */
  mode?: "sync" | "async";
  /** sync mode: how long to wait for the pipeline before falling back to 202. */
  syncTimeoutMs?: number;
}

const handleError: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server. Please try again." });
};

export function createApp(deps: AppDeps) {
  const app = express();
  app.disable("x-powered-by");
  app.use(requireAuth);
  app.use("/reports", reportsRouter(deps));
  app.use("/trails", trailsRouter(deps));
  app.use((_req, _res, next) => next(new HttpError(404, "Not found.")));
  app.use(handleError);
  return app;
}
