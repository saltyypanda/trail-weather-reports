// POST /reports/image   validate, create a "received" report, enqueue it for the broker -> 202 { reportId }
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

export function reportsRouter({ dataServer, queue, uploadDir }: AppDeps): Router {
  const router = Router();

  async function submit(file: Express.Multer.File, body: Record<string, unknown>, user: User): Promise<string> {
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
    const now = new Date().toISOString();
    const report: TrailReport = {
      id: reportId,
      trailId,
      location,
      source: "image",
      stewardId: user.id,
      submittedAt: now,
      comments,
      status: "received",
      raw: {},
      audit: [{ at: now, step: "received", outcome: "ok" }],
    };
    await dataServer.createReport(report);

    try {
      await queue.enqueue({ reportId, imagePath: file.path, mimeType, trailId, location, stewardId: user.id, comments });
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
    uploadImage(uploadDir),
    asyncHandler(async (req, res) => {
      const { file } = req;
      if (!file) throw new HttpError(400, "A photo is required. Supported formats: JPEG, PNG.");
      try {
        const reportId = await submit(file, req.body, res.locals.user);
        res.status(202).json({ reportId });
      } catch (err) {
        await rm(file.path, { force: true });
        throw err;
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
