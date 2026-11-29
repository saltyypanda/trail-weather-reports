// Provider-neutral interfaces. The broker and API depend only on these, implementing the
// other team's "interface between our code and the provider" mitigation for vendor outage/change.

export interface OcrClient {
  /** RIT: POST /OCRService/api/ProcessFile?ocrLib=std (multipart, .png/.jpg, single page) -> { _text } */
  extractText(image: Buffer, fileName: string): Promise<string>;
}

export interface ParsedField { fieldName: string; fieldValue: string }

export interface ParserClient {
  /** RIT: POST /ParserService/api/ReadForm (multipart text file) -> { allFields: [{fieldName, fieldValue}] } */
  readForm(text: string, fileName: string): Promise<ParsedField[]>;
}

export interface DocRepoClient {
  /** RIT DM: upload via FTP (REST API is read-only). Returns the stored file name. */
  upload(file: Buffer, fileName: string): Promise<string>;
  /** RIT: GET /DMService/api/ListFiles -> [{ fileName }] */
  list(): Promise<string[]>;
  /** RIT: GET /DMService/api/DownloadFile?fileName= -> file bytes */
  download(fileName: string): Promise<Buffer>;
}

/** Thrown by any client; `service` lets the broker map it to failed_ocr / failed_parse / failed_internal. */
export class RitServiceError extends Error {
  constructor(public service: "ocr" | "parser" | "dm", message: string, public retryable = true) {
    super(`[${service}] ${message}`);
  }
}
