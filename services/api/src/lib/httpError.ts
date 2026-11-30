// An error whose message is safe to show to the user. The app's error handler sends { error: message }.
import type { RequestHandler } from "express";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Express 4 does not catch rejected promises, so async handlers forward them to the error handler. */
export function asyncHandler(handler: (...args: Parameters<RequestHandler>) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res, next).catch(next);
  };
}
