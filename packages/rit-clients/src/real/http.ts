// Shared fetch helper for the real RIT clients: timeout, and HTTP/network errors -> RitServiceError.
import { RitServiceError, type ServiceName } from "../types.js";

export async function ritFetch(
  service: ServiceName,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    // Network failure or timeout: the server may recover, so let the broker retry.
    const reason = err instanceof Error && err.name === "TimeoutError" ? `timed out after ${timeoutMs} ms` : String(err);
    throw new RitServiceError(service, reason, true);
  }
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).slice(0, 200);
    // 5xx / 429 can be transient; other 4xx mean the request itself is bad.
    const retryable = res.status >= 500 || res.status === 429;
    throw new RitServiceError(service, `HTTP ${res.status} ${body}`.trim(), retryable);
  }
  return res;
}
