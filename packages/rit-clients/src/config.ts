// Reads RIT_* and STORAGE_* environment variables (see .env.example) into a typed config object.
import type { ServiceName } from "./types.js";

export const RIT_TIMEOUT_MS = 30_000;

export interface RitConfig {
  baseUrl: string;                  // RIT_BASE_URL
  mode: "real" | "fake";            // RIT_MODE
  fakeFail?: ServiceName;           // FAKE_FAIL: make that fake client throw
  fakeOcrDelayMs: number;           // FAKE_OCR_DELAY_MS: simulate slow OCR in fake mode (real std OCR is ~15 s)
  ocrLib: "std";                    // never "pro": it costs $1/document
  timeoutMs: number;                // RIT_TIMEOUT_MS
}

export interface StorageConfig {
  mode: "s3" | "local";             // STORAGE_MODE
  localDir: string;                 // STORAGE_LOCAL_DIR (local mode)
  endpoint?: string;                // S3_ENDPOINT, e.g. http://s3:9090 (S3Mock). Empty = real AWS
  region: string;                   // S3_REGION
  bucket: string;                   // S3_BUCKET
  accessKeyId?: string;             // S3_ACCESS_KEY
  secretAccessKey?: string;         // S3_SECRET_KEY
}

const SERVICES: ServiceName[] = ["ocr", "parser", "dm", "storage"];

function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return value && Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function loadRitConfig(env: NodeJS.ProcessEnv = process.env): RitConfig {
  const mode = env.RIT_MODE === "real" ? "real" : "fake";
  const fakeFail = SERVICES.find((s) => s === env.FAKE_FAIL);
  return {
    baseUrl: (env.RIT_BASE_URL || "https://seappserver1.se.rit.edu").replace(/\/+$/, ""),
    mode,
    fakeFail,
    fakeOcrDelayMs: num(env.FAKE_OCR_DELAY_MS, 0),
    ocrLib: "std",
    timeoutMs: num(env.RIT_TIMEOUT_MS, RIT_TIMEOUT_MS),
  };
}

export function loadStorageConfig(env: NodeJS.ProcessEnv = process.env): StorageConfig {
  return {
    mode: env.STORAGE_MODE === "s3" ? "s3" : "local",
    localDir: env.STORAGE_LOCAL_DIR || "./tmp/storage",
    endpoint: env.S3_ENDPOINT || undefined,
    region: env.S3_REGION || "us-east-1",
    bucket: env.S3_BUCKET || "trail-reports",
    accessKeyId: env.S3_ACCESS_KEY || undefined,
    secretAccessKey: env.S3_SECRET_KEY || undefined,
  };
}
