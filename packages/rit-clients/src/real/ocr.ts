// RitOcrClient: calls the RIT OCR service synchronously.
// POST {baseUrl}/OCRService/api/ProcessFile?ocrLib={std|pro}
//   body: multipart/form-data with the image (field name undocumented; probe confirms - try "file")
//   header: Accept: application/json
//   response: { "_text": "..." }
// Empty _text should be treated as an OCR failure (unreadable image -> failed_ocr).
import type { OcrClient } from "../types.js";
import type { RitConfig } from "../config.js";

export class RitOcrClient implements OcrClient {
  constructor(private cfg: RitConfig) {}
  async extractText(image: Buffer, fileName: string): Promise<string> {
    throw new Error("Not implemented");
  }
}
