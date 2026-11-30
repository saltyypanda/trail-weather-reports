// Reads RIT_* environment variables (see .env.example) into a typed config object.
// Per-call timeout for RIT requests.
export const RIT_TIMEOUT_MS = 30_000;

export interface RitConfig {
  baseUrl: string;          // RIT_BASE_URL
  mode: "real" | "fake";    // RIT_MODE
  fakeFail?: "ocr" | "parser" | "dm"; // FAKE_FAIL
  ftp: { host: string; user: string; password: string }; // RIT_FTP_*
}

export function loadRitConfig(env = process.env): RitConfig {
  // TODO: apply the .env.example defaults; require the ftp values only when mode === "real"
  throw new Error("Not implemented");
}
