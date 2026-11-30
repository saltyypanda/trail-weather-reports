// Typed HTTP client for services/data-server.
import { Trail, TrailReport, type AuditEntry, type ReportStatus } from "@twr/shared";

const TIMEOUT_MS = 5000;

export interface DataServerClient {
  createReport(report: TrailReport): Promise<void>;
  /** Returns null when the report does not exist. */
  getReport(id: string): Promise<TrailReport | null>;
  updateStatus(id: string, update: { status: ReportStatus; audit: AuditEntry }): Promise<void>;
  listTrails(): Promise<Trail[]>;
}

export function createDataServerClient(baseUrl: string): DataServerClient {
  async function call(method: string, path: string, body?: unknown): Promise<Response> {
    const res = await fetch(baseUrl + path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok && res.status !== 404) throw new Error(`data-server ${method} ${path} returned ${res.status}`);
    return res;
  }

  async function write(method: string, path: string, body: unknown): Promise<void> {
    const res = await call(method, path, body);
    if (!res.ok) throw new Error(`data-server ${method} ${path} returned ${res.status}`);
  }

  return {
    createReport: (report) => write("POST", "/api/reports", report),
    updateStatus: (id, update) => write("PATCH", `/api/reports/${encodeURIComponent(id)}/status`, update),
    async getReport(id) {
      const res = await call("GET", `/api/reports/${encodeURIComponent(id)}`);
      return res.ok ? TrailReport.parse(await res.json()) : null;
    },
    async listTrails() {
      const res = await call("GET", "/api/trails");
      if (!res.ok) throw new Error(`data-server GET /api/trails returned ${res.status}`);
      return Trail.array().parse(await res.json());
    },
  };
}
