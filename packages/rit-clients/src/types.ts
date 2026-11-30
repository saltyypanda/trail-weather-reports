// Provider-neutral interfaces. The broker and API depend only on these, implementing the
// other team's "interface between our code and the provider" mitigation for vendor outage/change.

export interface OcrClient {
  /** RIT: POST /ocrservice/api/ProcessFile?ocrLib=std (multipart "file", .png/.jpg, single page) -> { _text } */
  extractText(image: Buffer, fileName: string): Promise<string>;
}

export interface ParsedField { fieldName: string; fieldValue: string }

export interface ParserClient {
  /** RIT: POST /parserservice/api/ReadForm (multipart .txt "file") -> { allFields: [{fieldName, fieldValue}] } */
  readForm(text: string, fileName: string): Promise<ParsedField[]>;
}

/**
 * RIT Document Management (DM) repository. Read-only for us: the REST API has no upload and
 * we were told not to expect FTP access, so originals go to ObjectStore instead.
 */
export interface DocRepoClient {
  /** GET /dmservice/api/ListFiles -> [{ fileName }] */
  list(): Promise<string[]>;
  /** GET /dmservice/api/DownloadFile?fileName= -> file bytes */
  download(fileName: string): Promise<Buffer>;
}

/** S3-compatible object storage for original images (S3Mock locally, AWS S3 if we ever want it). */
export interface ObjectStore {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
}

export type ServiceName = "ocr" | "parser" | "dm" | "storage";

/** Thrown by any client; `service` lets the broker map it to failed_ocr / failed_parse / failed_internal. */
export class RitServiceError extends Error {
  constructor(public service: ServiceName, message: string, public retryable = true) {
    super(`[${service}] ${message}`);
    this.name = "RitServiceError";
  }
}
