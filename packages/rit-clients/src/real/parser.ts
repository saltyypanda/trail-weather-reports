// RitParserClient: calls the RIT Parser (text extraction) service.
// POST {baseUrl}/parserservice/api/ReadForm
//   body: multipart/form-data with the OCR text uploaded as a .txt file (field name "file")
//   response: { "allFields": [ { "fieldName": "...", "fieldValue": "..." } ] }
// It picks up generic "Label: value" lines, so trail-log labels come back as fields. An empty
// list is not an error here; the normalizer decides whether anything useful was recognized.
import { RitServiceError, type ParserClient, type ParsedField } from "../types.js";
import type { RitConfig } from "../config.js";
import { ritFetch } from "./http.js";

export class RitParserClient implements ParserClient {
  constructor(private cfg: RitConfig) {}

  async readForm(text: string, fileName: string): Promise<ParsedField[]> {
    const form = new FormData();
    const txtName = fileName.replace(/\.[^.]+$/, "") + ".txt";
    form.append("file", new Blob([text], { type: "text/plain" }), txtName);
    const res = await ritFetch(
      "parser",
      `${this.cfg.baseUrl}/parserservice/api/ReadForm`,
      { method: "POST", body: form, headers: { Accept: "application/json" } },
      this.cfg.timeoutMs,
    );
    const body = (await res.json().catch(() => null)) as { allFields?: unknown } | null;
    if (!body || !Array.isArray(body.allFields)) {
      throw new RitServiceError("parser", "response had no allFields array", false);
    }
    return body.allFields
      .filter((f): f is ParsedField =>
        typeof f?.fieldName === "string" && typeof f?.fieldValue === "string")
      .map((f) => ({ fieldName: f.fieldName, fieldValue: f.fieldValue }));
  }
}
