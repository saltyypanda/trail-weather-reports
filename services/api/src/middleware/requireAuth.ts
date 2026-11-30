// Auth stub. The proposal treats the Auth Server as external, so this slice does not implement it:
// every request acts as STUB_STEWARD. A real token check goes here.
import { STUB_STEWARD } from "@twr/shared";
import type { RequestHandler } from "express";

export const requireAuth: RequestHandler = (_req, res, next) => {
  res.locals.user = STUB_STEWARD;
  next();
};
