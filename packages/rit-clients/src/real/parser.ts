// RitParserClient: calls the RIT Parser (text extraction) service.
// POST {baseUrl}/ParserService/api/ReadForm
//   body: multipart/form-data with the OCR text uploaded as a .txt file (field name "file")
//   response: { "allFields": [ { "fieldName": "...", "fieldValue": "..." } ] }
// Note: the parser's "default fields" target the course's medical-application forms, so the
// normalizer must not assume trail-specific field names come back (none recognized -> failed_parse).
import type { ParserClient, ParsedField } from "../types.js";
import type { RitConfig } from "../config.js";

export class RitParserClient implements ParserClient {
  constructor(private cfg: RitConfig) {}
  async readForm(text: string, fileName: string): Promise<ParsedField[]> {
    throw new Error("Not implemented");
  }
}
