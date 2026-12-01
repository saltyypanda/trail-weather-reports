// RitOcrClient: calls the RIT OCR service synchronously.
// POST {baseUrl}/ocrservice/api/ProcessFile?ocrLib=std   (never pro: it costs $1/document)
//   body: multipart/form-data with the image (field name "file")
//   response: { "_text": "..." }
// Empty _text is treated as an OCR failure (unreadable image -> failed_ocr). Measured ~14-17 s per image.
import { RitServiceError, type OcrClient } from "../types.js";
import type { RitConfig } from "../config.js";
import { ritFetch } from "./http.js";

export function mimeFor(fileName: string): string {
  return /\.png$/i.test(fileName) ? "image/png" : "image/jpeg";
}

export class RitOcrClient implements OcrClient {
  constructor(private cfg: RitConfig) {}

  async extractText(image: Buffer, fileName: string): Promise<string> {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(image)],{ type: mimeFor(fileName) }), fileName);
    const res = await ritFetch(
      "ocr",
      `${this.cfg.baseUrl}/ocrservice/api/ProcessFile?ocrLib=${this.cfg.ocrLib}`,
      { method: "POST", body: form, headers: { Accept: "application/json" } },
      this.cfg.timeoutMs,
    );
    const body = (await res.json().catch(() => ({}))) as { _text?: unknown };
    const text = typeof body._text === "string" ? body._text.trim() : "";
    if (!text) throw new RitServiceError("ocr", "no text recognized in image", false);
    return text;
  }
}
