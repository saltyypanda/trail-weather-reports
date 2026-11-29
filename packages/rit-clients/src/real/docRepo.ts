// RitDocRepoClient: the RIT Document Management (DM) repository.
// - upload:   FTP (basic-ftp) using the team account from the instructor; REST has no upload.
// - list:     GET {baseUrl}/DMService/api/ListFiles            -> [{ "fileName": "..." }]
// - download: GET {baseUrl}/DMService/api/DownloadFile?fileName= -> file bytes
// Stores the original steward photo so it is preserved for audit/manual review (UC-1 supplemental info).
import type { DocRepoClient } from "../types.js";
import type { RitConfig } from "../config.js";

export class RitDocRepoClient implements DocRepoClient {
  constructor(private cfg: RitConfig) {}
  async upload(file: Buffer, fileName: string): Promise<string> { throw new Error("Not implemented"); }
  async list(): Promise<string[]> { throw new Error("Not implemented"); }
  async download(fileName: string): Promise<Buffer> { throw new Error("Not implemented"); }
}
