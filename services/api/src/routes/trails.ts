// GET /trails: trails for the submit form's dropdowns.
import { Router } from "express";
import type { AppDeps } from "../app.js";
import { asyncHandler } from "../lib/httpError.js";

export function trailsRouter({ dataServer }: AppDeps): Router {
  const router = Router();
  router.get(
    "/",
    asyncHandler(async (_req, res) => {
      res.json(await dataServer.listTrails());
    }),
  );
  return router;
}
