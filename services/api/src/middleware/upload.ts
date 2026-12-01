// Receives the "image" file of a multipart request and saves it to uploadDir, which the broker shares.
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { open } from "node:fs/promises";
import path from "node:path";
import type { SubmitImageJob } from "@twr/shared";
import type { RequestHandler } from "express";
import multer from "multer";
import { HttpError } from "../lib/httpError.js";

type ImageType = SubmitImageJob["mimeType"];

// Steward uploads are JPEG only. RIT OCR time grows with file size: the same trail-log photo took
// 138 s as a 2.7 MB PNG and 16 s as a 292 KB JPEG, so PNG photos blow the 30 s processing target.
// (PNG is still valid in the job type because RIT DM imports are PNGs.)
const EXTENSIONS: Partial<Record<ImageType, string[]>> = {
  "image/jpeg": [".jpg", ".jpeg"],
};
const SIGNATURES: Partial<Record<ImageType, Buffer>> = {
  "image/jpeg": Buffer.from([0xff, 0xd8, 0xff]),
};
const MAX_BYTES = 10 * 1024 * 1024;

export const UNSUPPORTED_IMAGE = "Unsupported file. Supported format: JPEG.";

function isImageType(mimeType: string): mimeType is ImageType {
  return Object.hasOwn(EXTENSIONS, mimeType);
}

/** Checks the file's first bytes, since the declared type comes from the client. */
export async function detectImageType(filePath: string): Promise<ImageType | null> {
  const file = await open(filePath);
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(8), 0, 8, 0);
    const start = buffer.subarray(0, bytesRead);
    for (const [type, signature] of Object.entries(SIGNATURES)) {
      if (signature && start.subarray(0, signature.length).equals(signature)) return type as ImageType;
    }
    return null;
  } finally {
    await file.close();
  }
}

export function uploadImage(uploadDir: string): RequestHandler {
  const dir = path.resolve(uploadDir);
  mkdirSync(dir, { recursive: true });

  const receive = multer({
    storage: multer.diskStorage({
      destination: dir,
      // Never use the client's file name. The report takes its id from this name.
      filename: (_req, file, done) => done(null, randomUUID() + path.extname(file.originalname).toLowerCase()),
    }),
    limits: { fileSize: MAX_BYTES, files: 1, fieldSize: 10 * 1024 },
    fileFilter: (_req, file, done) => {
      const extension = path.extname(file.originalname).toLowerCase();
      if (isImageType(file.mimetype) && EXTENSIONS[file.mimetype]?.includes(extension)) done(null, true);
      else done(new HttpError(400, UNSUPPORTED_IMAGE));
    },
  }).single("image");

  return (req, res, next) => {
    receive(req, res, (err: unknown) => {
      if (!(err instanceof multer.MulterError)) return next(err);
      if (err.code === "LIMIT_FILE_SIZE") return next(new HttpError(400, "The photo is larger than 10 MB."));
      next(new HttpError(400, `Invalid upload: ${err.message}.`));
    });
  };
}
