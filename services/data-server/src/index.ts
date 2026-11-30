import express from "express";
import { z } from "zod";
import type { Db } from "mongodb";
import { connectDatabase } from "./db.js";
import { ReportRepository, TrailRepository } from "./repositories.js";

const Progress = z.object({
  status: z.enum(["received", "stored", "ocr_done", "parsed", "awaiting_validation", "failed_ocr", "failed_parse", "failed_internal"]),
  audit: z.object({ at: z.string().datetime(), step: z.string(), outcome: z.enum(["ok", "error", "retry"]), detail: z.string().optional() }),
  raw: z.record(z.unknown()).optional(),
});

export function createApp(db: Db) {
  const app = express();
  const reports = new ReportRepository(db.collection("reports"));
  const trails = new TrailRepository(db.collection("trails"));
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));
  app.post("/api/reports", async (req, res, next) => {
    try { await reports.create(req.body); res.status(201).json({ ok: true }); } catch (e) { next(e); }
  });
  app.patch("/api/reports/:id/status", async (req, res, next) => {
    try {
      const input = Progress.safeParse(req.body);
      if (!input.success) return res.status(400).json({ error: "Invalid status update." });
      const found = await reports.updateProgress(req.params.id, input.data);
      return found ? res.json({ ok: true }) : res.status(404).json({ error: "Report not found." });
    } catch (e) { return next(e); }
  });
  app.post("/api/SaveData", async (req, res, next) => {
    try { await reports.save(req.body); res.json({ ok: true }); } catch (e) { next(e); }
  });
  app.get("/api/reports/:id", async (req, res, next) => {
    try { const report = await reports.get(req.params.id); return report ? res.json(report) : res.status(404).json({ error: "Report not found." }); } catch (e) { return next(e); }
  });
  app.get("/api/trails", async (_req, res, next) => {
    try { res.json(await trails.list()); } catch (e) { next(e); }
  });
  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    if (err instanceof z.ZodError) return res.status(400).json({ error: "Invalid report document." });
    return res.status(500).json({ error: "Data server error." });
  });
  return app;
}

if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT ?? 3003);
  void connectDatabase().then(({ client, db }) => {
    createApp(db).listen(port, "0.0.0.0", () => console.log(`data-server listening on ${port}`));
    const shutdown = () => { void client.close().finally(() => process.exit(0)); };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  }).catch((error) => { console.error("Could not connect to MongoDB:", error); process.exitCode = 1; });
}
