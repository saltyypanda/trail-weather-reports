// Reads RIT_* environment variables (see .env.example) into a typed config object.
export interface RitConfig {
  baseUrl: string;          // RIT_BASE_URL
  mode: "real" | "fake";    // RIT_MODE
  fakeFail?: "ocr" | "parser" | "dm"; // FAKE_FAIL
  ocrLib: "std" | "pro";    // OCR_LIB (pro costs $1/document - keep std)
  timeoutMs: number;        // RIT_TIMEOUT_MS
  ftp: { host: string; user: string; password: string }; // RIT_FTP_*
}

export function loadRitConfig(env = process.env): RitConfig {
  // TODO: validate required values when mode === "real"
  throw new Error("Not implemented");
}
