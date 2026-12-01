// HTTP clients for the internal normalizer and data-server, with per-call timeouts.
import {
  NormalizeResponse, TrailReport, type NormalizeRequest, type NormalizedFields, type SaveDataRequest, type StatusUpdate,
} from "@twr/shared";

const TIMEOUT_MS = 5000;

/** An internal service answered with an error status (or not at all). */
export class InternalServiceError extends Error {
  constructor(public service: "normalizer" | "data-server", message: string, public status?: number) {
    super(`[${service}] ${message}`);
    this.name = "InternalServiceError";
  }
  /** 5xx, 429 and network errors may pass; other 4xx will not. */
  get retryable(): boolean {
    return this.status === undefined || this.status >= 500 || this.status === 429;
  }
}

/** The normalizer found no trail fields in the parser output (HTTP 422). */
export class NoRecognizedFieldsError extends Error {
  constructor() {
    super("no recognized trail fields in parser output");
    this.name = "NoRecognizedFieldsError";
  }
}

export interface NormalizerClient {
  normalize(parserFields: NormalizeRequest["parserFields"]): Promise<NormalizedFields>;
}

export interface DataServerClient {
  getReport(reportId: string): Promise<TrailReport>;
  updateStatus(reportId: string, update: StatusUpdate): Promise<void>;
  saveData(report: SaveDataRequest): Promise<void>;
}

async function post(
  service: InternalServiceError["service"], method: string, url: string, body: unknown,
): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new InternalServiceError(service, `${method} ${url}: ${String(err)}`);
  }
  return res;
}

export function createNormalizerClient(baseUrl: string): NormalizerClient {
  return {
    async normalize(parserFields) {
      const res = await post("normalizer", "POST", `${baseUrl}/api/NormalizeJson`, { parserFields });
      if (res.status === 422) throw new NoRecognizedFieldsError();
      if (!res.ok) throw new InternalServiceError("normalizer", `NormalizeJson returned ${res.status}`, res.status);
      return NormalizeResponse.parse(await res.json());
    },
  };
}

export function createDataServerClient(baseUrl: string): DataServerClient {
  async function write(method: string, path: string, body: unknown) {
    const res = await post("data-server", method, baseUrl + path, body);
    if (!res.ok) throw new InternalServiceError("data-server", `${method} ${path} returned ${res.status}`, res.status);
  }
  return {
    async getReport(id) {
      const path = `/api/reports/${encodeURIComponent(id)}`;
      const res = await post("data-server", "GET", baseUrl + path, undefined);
      if (!res.ok) throw new InternalServiceError("data-server", `GET ${path} returned ${res.status}`, res.status);
      return TrailReport.parse(await res.json());
    },
    updateStatus: (id, update) => write("PATCH", `/api/reports/${encodeURIComponent(id)}/status`, update),
    saveData: (body) => write("POST", "/api/SaveData", body),
  };
}
