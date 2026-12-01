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

// Any size of PNG or JPEG is fine here: the broker shrinks every image before OCR
// (services/broker/src/prepare.ts), since RIT OCR is far slower on large images.
const EXTENSIONS: Partial<Record<ImageType, string[]>> = {
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
};
const SIGNATURES: Partial<Record<ImageType, Buffer>> = {
  "image/png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  "image/jpeg": Buffer.from([0xff, 0xd8, 0xff]),
};
const MAX_BYTES = 10 * 1024 * 1024;

export const UNSUPPORTED_IMAGE = "Unsupported file. Supported formats: JPEG, PNG.";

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
