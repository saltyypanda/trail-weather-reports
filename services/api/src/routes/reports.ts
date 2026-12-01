// POST /reports/image   validate, create a "received" report, enqueue it for the broker
//                       sync mode (default, their design) -> waits for the pipeline, then 201 { reportId, status }
//                       async mode (our recommendation)   -> 202 { reportId } right away
// GET  /reports/:id     status, audit and (on success) normalized fields; polled by the web app
import { rm } from "node:fs/promises";
import path from "node:path";
import type { TrailReport, User } from "@twr/shared";
import { Router } from "express";
import type { AppDeps } from "../app.js";
import { asyncHandler, HttpError } from "../lib/httpError.js";
import { detectImageType, UNSUPPORTED_IMAGE, uploadImage } from "../middleware/upload.js";

function textField(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function reportsRouter({
  dataServer, queue, uploadDir, mode = "sync", syncTimeoutMs = 120_000,
}: AppDeps): Router {
  const router = Router();

  async function submit(
    file: Express.Multer.File, body: Record<string, unknown>, user: User, receivedAt: string,
  ): Promise<string> {
    const trailId = textField(body.trailId);
    const location = textField(body.location);
    const comments = textField(body.comments) || undefined;
    if (!trailId || !location) throw new HttpError(400, "Trail and location are required.");

    const mimeType = await detectImageType(file.path);
    if (!mimeType || mimeType !== file.mimetype) throw new HttpError(400, UNSUPPORTED_IMAGE);

    const trail = (await dataServer.listTrails()).find((t) => t.id === trailId);
    if (!trail) throw new HttpError(400, "Unknown trail.");
    if (!trail.locations.includes(location)) throw new HttpError(400, "Unknown location for this trail.");

    const reportId = path.parse(file.filename).name;
    const report: TrailReport = {
      id: reportId,
      trailId,
      location,
      source: "image",
      stewardId: user.id,
      submittedAt: receivedAt,
      comments,
      status: "received",
      raw: {},
      audit: [{ at: new Date().toISOString(), step: "received", outcome: "ok" }],
      timings: { mode },
    };
    await dataServer.createReport(report);

    try {
      await queue.enqueue({
        reportId, imagePath: file.path, mimeType, trailId, location, stewardId: user.id, comments,
        submittedAt: receivedAt, // start of the QA clock: when the request reached the API
      });
    } catch (err) {
      // The record exists but will never be processed, so don't leave it as "received".
      await dataServer
        .updateStatus(reportId, {
          status: "failed_internal",
          audit: { at: new Date().toISOString(), step: "enqueue", outcome: "error", detail: (err as Error).message },
        })
        .catch((updateErr) => console.error(`Could not mark report ${reportId} as failed:`, updateErr));
      throw err;
    }
    return reportId;
  }

  router.post(
    "/image",
    (_req, res, next) => {
      res.locals.receivedAt = new Date().toISOString(); // before the upload is read
      next();
    },
    uploadImage(uploadDir),
    asyncHandler(async (req, res) => {
      const { file } = req;
      if (!file) throw new HttpError(400, "A photo is required. Supported formats: JPEG, PNG.");
      let reportId: string;
      try {
        reportId = await submit(file, req.body, res.locals.user, res.locals.receivedAt);
      } catch (err) {
        await rm(file.path, { force: true });
        throw err;
      }

      if (mode === "async") {
        res.status(202).json({ reportId });
        return;
      }
      // sync: the steward waits for the whole pipeline, as in the other team's design.
      try {
        const result = await queue.waitForResult(reportId, syncTimeoutMs);
        res.status(201).json({ reportId, status: result.status });
      } catch (err) {
        // Still processing (or Redis hiccup): the report exists, so let the page poll for it.
        console.error(`sync wait for ${reportId} ended early:`, (err as Error).message);
        res.status(202).json({ reportId });
      }
    }),
  );

  router.get(
    "/:id",
    asyncHandler(async (req, res) => {
      const report = await dataServer.getReport(req.params.id);
      if (!report) throw new HttpError(404, "Report not found.");
      res.json(report);
    }),
  );

  return router;
}
