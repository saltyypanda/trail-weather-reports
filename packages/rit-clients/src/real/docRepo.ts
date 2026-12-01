// RitDocRepoClient: the RIT Document Management (DM) repository, read-only over REST.
// - list:     GET {baseUrl}/dmservice/api/ListFiles                 -> [{ "fileName": "..." }]
// - download: GET {baseUrl}/dmservice/api/DownloadFile?fileName=... -> file bytes
// No upload: there is no REST upload and we have no FTP access (Bobby, 2026-11-30: "use an
// alternative service (like S3)"). Originals are kept in ObjectStore instead.
import { RitServiceError, type DocRepoClient } from "../types.js";
import type { RitConfig } from "../config.js";
import { ritFetch } from "./http.js";

export class RitDocRepoClient implements DocRepoClient {
  constructor(private cfg: RitConfig) {}

  async list(): Promise<string[]> {
    const res = await ritFetch("dm", `${this.cfg.baseUrl}/dmservice/api/ListFiles`,
      { headers: { Accept: "application/json" } }, this.cfg.timeoutMs);
    const body = (await res.json().catch(() => null)) as unknown;
    if (!Array.isArray(body)) throw new RitServiceError("dm", "ListFiles did not return an array", false);
    return body
      .map((f) => (typeof f?.fileName === "string" ? f.fileName : undefined))
      .filter((n): n is string => Boolean(n));
  }

  async download(fileName: string): Promise<Buffer> {
    const url = `${this.cfg.baseUrl}/dmservice/api/DownloadFile?fileName=${encodeURIComponent(fileName)}`;
    const res = await ritFetch("dm", url, {}, this.cfg.timeoutMs);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length === 0) throw new RitServiceError("dm", `${fileName} is empty or missing`, false);
    return bytes;
  }
}
