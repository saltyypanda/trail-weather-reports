// Calls to the API service. Vite proxies /api/* to it (see vite.config.ts).
// Errors are expected as { error: string }.
import type { Trail, TrailReport } from "@twr/shared";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "Could not reach the server. Check your connection and try again.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, body?.error ?? "Something went wrong on the server. Please try again.");
  }
  if (body === null) throw new ApiError(res.status, "The server sent an unexpected response.");
  return body as T;
}

export interface SubmitReportInput {
  trailId: string;
  location: string;
  image: File;
  comments?: string;
}

export function submitImageReport(input: SubmitReportInput): Promise<{ reportId: string }> {
  const form = new FormData();
  form.append("trailId", input.trailId);
  form.append("location", input.location);
  if (input.comments) form.append("comments", input.comments);
  form.append("image", input.image);
  return request("/reports/image", { method: "POST", body: form });
}

export function getReport(id: string, signal?: AbortSignal): Promise<TrailReport> {
  return request(`/reports/${encodeURIComponent(id)}`, { signal });
}

export function listTrails(signal?: AbortSignal): Promise<Trail[]> {
  return request("/trails", { signal });
}
