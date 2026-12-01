// Shrinks every image to a small JPEG before it goes to RIT OCR ("manage resource demand").
// RIT OCR time grows with image size. The same trail-log photo took:
//   138 s as a 2.7 MB PNG (1122x1402)   16 s as a 292 KB JPEG (1122x1402)   84 s as a 1.6 MB JPEG (3024x3779)
// so the broker sends OCR at most OCR_MAX_EDGE px on the long side, as a JPEG. The untouched original
// is still what goes to object storage.
import sharp from "sharp";
import { BadImageError } from "./errors.js";

export const DEFAULT_OCR_MAX_EDGE = 1400; // the size measured at ~16 s

export interface PreparedImage {
  data: Buffer;
  detail: string; // e.g. "3024x3779 1.6 MB -> 1121x1400 JPEG 290 KB"
}

const size = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;

export async function prepareForOcr(image: Buffer, maxEdge = DEFAULT_OCR_MAX_EDGE): Promise<PreparedImage> {
  try {
    const before = await sharp(image).metadata();
    const { data, info } = await sharp(image)
      .rotate() // apply the phone's EXIF orientation so the text is upright
      .resize({ width: maxEdge, height: maxEdge, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }) // PNG transparency -> white, JPEG has no alpha
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    return {
      data,
      detail: `${before.width}x${before.height} ${size(image.length)} -> ${info.width}x${info.height} JPEG ${size(data.length)}`,
    };
  } catch (err) {
    throw new BadImageError(`could not read the image: ${err instanceof Error ? err.message : String(err)}`);
  }
}
