// Factories: return real or fake clients based on config. Callers never import impls directly.
import { loadRitConfig, loadStorageConfig, type RitConfig, type StorageConfig } from "./config.js";
import type { DocRepoClient, ObjectStore, OcrClient, ParserClient } from "./types.js";
import { RitOcrClient } from "./real/ocr.js";
import { RitParserClient } from "./real/parser.js";
import { RitDocRepoClient } from "./real/docRepo.js";
import { FakeDocRepoClient, FakeOcrClient, FakeParserClient } from "./fake/index.js";
import { LocalObjectStore, S3ObjectStore } from "./storage.js";

export * from "./types.js";
export * from "./config.js";
export { sniffImageType } from "./image.js";
export { MemoryObjectStore, parseLikeRit } from "./fake/index.js";

export interface RitClients {
  ocr: OcrClient;
  parser: ParserClient;
  docRepo: DocRepoClient;
}

/** RIT_MODE=real -> calls seappserver; RIT_MODE=fake -> fixtures (FAKE_FAIL / FAKE_OCR_DELAY_MS apply). */
export function createRitClients(cfg: RitConfig = loadRitConfig()): RitClients {
  if (cfg.mode === "real") {
    return { ocr: new RitOcrClient(cfg), parser: new RitParserClient(cfg), docRepo: new RitDocRepoClient(cfg) };
  }
  return {
    ocr: new FakeOcrClient(cfg.fakeFail, cfg.fakeOcrDelayMs),
    parser: new FakeParserClient(cfg.fakeFail),
    docRepo: new FakeDocRepoClient(cfg.fakeFail),
  };
}

/** STORAGE_MODE=s3 -> S3 or S3Mock; STORAGE_MODE=local -> a folder (STORAGE_LOCAL_DIR). */
export function createObjectStore(cfg: StorageConfig = loadStorageConfig()): ObjectStore {
  return cfg.mode === "s3" ? new S3ObjectStore(cfg) : new LocalObjectStore(cfg.localDir);
}
