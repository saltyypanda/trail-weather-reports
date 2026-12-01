// Maps RitServiceError / internal HTTP errors to a terminal ReportStatus and decides retryable vs not.
import { RitServiceError } from "@twr/rit-clients";
import { InternalServiceError, NoRecognizedFieldsError } from "./clients.js";
import type { ReportStatus } from "@twr/shared";

/** The image itself is unusable (not PNG/JPEG, empty, too big). Retrying won't help. */
export class BadImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadImageError";
  }
}

export interface Classified {
  status: Extract<ReportStatus, "failed_ocr" | "failed_parse" | "failed_internal">;
  retryable: boolean;
}

export function classify(err: unknown): Classified {
  if (err instanceof BadImageError) return { status: "failed_ocr", retryable: false };
  if (err instanceof NoRecognizedFieldsError) return { status: "failed_parse", retryable: false };
  if (err instanceof RitServiceError) {
    const status = err.service === "ocr" ? "failed_ocr" : err.service === "parser" ? "failed_parse" : "failed_internal";
    return { status, retryable: err.retryable };
  }
  if (err instanceof InternalServiceError) return { status: "failed_internal", retryable: err.retryable };
  // Bugs and anything unexpected: don't hammer the services retrying them.
  return { status: "failed_internal", retryable: false };
}
